import { ethers } from "hardhat";
import fs from "fs";
import path from "path";

/**
 * @title Update DID Document Script
 * @dev Updates the URI and hash of an existing DID Document.
 * 
 * Usage:
 *   npx ts-node scripts/update.ts --did <hex-did> --uri <uri> --hash <hash>
 */
async function main() {
  const args = process.argv.slice(2);
  const didArg = args.find(arg => arg.startsWith("--did="));
  const uriArg = args.find(arg => arg.startsWith("--uri="));
  const hashArg = args.find(arg => arg.startsWith("--hash="));
  
  if (!didArg || !uriArg || !hashArg) {
    console.log("Usage: npx ts-node scripts/update.ts --did <hex-did> --uri <uri> --hash <hash>");
    console.log("");
    console.log("Arguments:");
    console.log("  --did  The DID identifier (bytes32 in hex format)");
    console.log("  --uri  New URI to the DID Document");
    console.log("  --hash New keccak256 hash of the DID Document JSON");
    process.exit(1);
  }
  
  const didId = didArg.split("=")[1];
  const newURI = uriArg.split("=")[1];
  const newHash = hashArg.split("=")[1];
  
  if (!didId.startsWith("0x") || didId.length !== 66) {
    console.error("Error: Invalid DID ID format.");
    process.exit(1);
  }
  
  if (!newHash.startsWith("0x") || newHash.length !== 66) {
    console.error("Error: Invalid hash format.");
    process.exit(1);
  }
  
  console.log("Updating DID Document...");
  console.log(`  DID ID: ${didId}`);
  console.log(`  New URI: ${newURI}`);
  console.log(`  New Hash: ${newHash}`);
  console.log("");
  
  const contractAddressPath = path.join(__dirname, "..", "deployment.json");
  let contractAddress: string;
  
  if (fs.existsSync(contractAddressPath)) {
    const deployment = JSON.parse(fs.readFileSync(contractAddressPath, "utf-8"));
    contractAddress = deployment.address;
  } else {
    contractAddress = process.env.CONTRACT_ADDRESS || "";
  }
  
  if (!contractAddress) {
    console.error("Error: Contract address not found.");
    process.exit(1);
  }
  
  const [signer] = await ethers.getSigners();
  const abzDid = await ethers.getContractAt("ABZDID", contractAddress, signer);
  
  try {
    const tx = await abzDid.updateDocument(didId, newURI, newHash);
    console.log("Transaction submitted:", tx.hash);
    const receipt = await tx.wait();
    
    console.log("\n========================================");
    console.log("DID Document Updated Successfully!");
    console.log("========================================");
    console.log(`Transaction Hash: ${receipt.hash}`);
    console.log(`Block Number: ${receipt.blockNumber}`);
    console.log("========================================\n");
  } catch (error: any) {
    console.error("Error updating DID:", error.message);
    process.exit(1);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
