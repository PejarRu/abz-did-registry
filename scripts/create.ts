import { ethers } from "hardhat";
import fs from "fs";
import path from "path";

/**
 * @title Create DID Script
 * @dev Creates a new DID with the given tag, URI, and document hash.
 * 
 * Usage:
 *   npx ts-node scripts/create.ts --tag <tag> --uri <uri> --hash <hash>
 * 
 * Example:
 *   npx ts-node scripts/create.ts --tag "banking" --uri "ipfs://Qm..." --hash "0x..."
 */
async function main() {
  const args = process.argv.slice(2);
  const tagArg = args.find(arg => arg.startsWith("--tag="));
  const uriArg = args.find(arg => arg.startsWith("--uri="));
  const hashArg = args.find(arg => arg.startsWith("--hash="));

  if (!tagArg || !uriArg || !hashArg) {
    console.log("Usage: npx ts-node scripts/create.ts --tag <tag> --uri <uri> --hash <hash>");
    console.log("");
    console.log("Arguments:");
    console.log("  --tag   Relationship tag (e.g., 'banking', 'healthcare')");
    console.log("  --uri   URI to the DID Document (ipfs:// or https://)");
    console.log("  --hash  keccak256 hash of the DID Document JSON");
    console.log("");
    console.log("Tip: Use scripts/hash.ts to calculate the hash of your DID Document");
    process.exit(1);
  }

  const tag = tagArg.split("=")[1];
  const docURI = uriArg.split("=")[1];
  const docHash = hashArg.split("=")[1];

  // Validate hash format
  if (!docHash.startsWith("0x") || docHash.length !== 66) {
    console.error("Error: Invalid hash format. Expected 0x followed by 64 hex characters.");
    process.exit(1);
  }

  console.log("Creating DID...");
  console.log(`  Tag:    ${tag}`);
  console.log(`  URI:    ${docURI}`);
  console.log(`  Hash:   ${docHash}`);
  console.log("");

  // Get contract from deployment
  const contractAddressPath = path.join(__dirname, "..", "deployment.json");
  let contractAddress: string;

  if (fs.existsSync(contractAddressPath)) {
    const deployment = JSON.parse(fs.readFileSync(contractAddressPath, "utf-8"));
    contractAddress = deployment.address;
  } else {
    // Try to get from environment or default
    contractAddress = process.env.CONTRACT_ADDRESS || "";
  }

  if (!contractAddress) {
    console.error("Error: Contract address not found.");
    console.error("Please deploy the contract first: npx ts-node scripts/deploy.ts");
    process.exit(1);
  }

  const [signer] = await ethers.getSigners();
  const abzDid = await ethers.getContractAt("ABZDID", contractAddress, signer);

  // Calculate didId for display - must match contract's _calculateDidId
  // Contract uses: keccak256(abi.encodePacked(controller, "|", tag))
  const controllerBytes = ethers.getBytes(await signer.getAddress());
  const separatorBytes = new TextEncoder().encode("|");
  const tagBytes = new TextEncoder().encode(tag);

  const combined = new Uint8Array(controllerBytes.length + separatorBytes.length + tagBytes.length);
  combined.set(controllerBytes, 0);
  combined.set(separatorBytes, controllerBytes.length);
  combined.set(tagBytes, controllerBytes.length + separatorBytes.length);

  const didId = ethers.keccak256(combined);

  console.log(`From address: ${await signer.getAddress()}`);
  console.log(`Calculated DID ID: ${didId}`);
  console.log("");

  try {
    const tx = await abzDid.createDID(tag, docURI, docHash);
    console.log("Transaction submitted:", tx.hash);
    console.log("Waiting for confirmation...");

    const receipt = await tx.wait();

    console.log("\n========================================");
    console.log("DID Created Successfully!");
    console.log("========================================");
    console.log(`DID ID: ${didId}`);
    console.log(`Transaction Hash: ${receipt.hash}`);
    console.log(`Block Number: ${receipt.blockNumber}`);
    console.log("========================================\n");

    // Parse events
    if (receipt.logs) {
      const iface = new ethers.Interface([
        "event DIDCreated(bytes32 indexed didId, address indexed controller, string docURI, bytes32 docHash)"
      ]);

      for (const log of receipt.logs) {
        try {
          const parsed = iface.parseLog(log);
          if (parsed && parsed.name === "DIDCreated") {
            console.log("Event DIDCreated emitted:");
            console.log(`  didId: ${parsed.args.didId}`);
            console.log(`  controller: ${parsed.args.controller}`);
          }
        } catch (e) {
          // Not our event, skip
        }
      }
    }
  } catch (error: any) {
    console.error("Error creating DID:", error.message);
    process.exit(1);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
