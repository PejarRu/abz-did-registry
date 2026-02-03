import { ethers } from "hardhat";
import fs from "fs";
import path from "path";

/**
 * @title Resolve DID Script
 * @dev Resolves a DID to its full record data.
 * 
 * Usage:
 *   npx ts-node scripts/resolve.ts --did <hex-did>
 * 
 * Example:
 *   npx ts-node scripts/resolve.ts --did 0x1234...
 */
async function main() {
  const args = process.argv.slice(2);
  const didArg = args.find(arg => arg.startsWith("--did="));
  
  if (!didArg) {
    console.log("Usage: npx ts-node scripts/resolve.ts --did <hex-did>");
    console.log("");
    console.log("Arguments:");
    console.log("  --did  The DID identifier (bytes32 in hex format, 0x...)");
    console.log("");
    console.log("Example:");
    console.log("  npx ts-node scripts/resolve.ts --did 0x8a35b3fcd8c5e46b5e4c7a2d3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2");
    process.exit(1);
  }
  
  const didId = didArg.split("=")[1];
  
  // Validate didId format
  if (!didId.startsWith("0x") || didId.length !== 66) {
    console.error("Error: Invalid DID ID format. Expected 0x followed by 64 hex characters.");
    process.exit(1);
  }
  
  console.log("Resolving DID...");
  console.log(`  DID ID: ${didId}`);
  console.log("");
  
  // Get contract from deployment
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
    console.error("Please deploy the contract first: npx ts-node scripts/deploy.ts");
    process.exit(1);
  }
  
  const abzDid = await ethers.getContractAt("ABZDID", contractAddress);
  
  try {
    const [controller, docURI, docHash, active, created_at, updated_at] = 
      await abzDid.resolve(didId);
    
    console.log("========================================");
    console.log("DID Resolution Result");
    console.log("========================================");
    console.log(`DID ID:      ${didId}`);
    console.log(`Controller: ${controller}`);
    console.log(`Doc URI:    ${docURI}`);
    console.log(`Doc Hash:   ${docHash}`);
    console.log(`Active:     ${active}`);
    console.log(`Created:    ${new Date(Number(created_at) * 1000).toISOString()}`);
    console.log(`Updated:    ${new Date(Number(updated_at) * 1000).toISOString()}`);
    console.log("========================================\n");
    
    // Verify integrity hint
    console.log("Integrity Verification:");
    console.log(`  To verify integrity, download the DID Document from:`);
    console.log(`  ${docURI}`);
    console.log(`  Calculate keccak256 hash and compare with: ${docHash}`);
    console.log("");
    
    if (!active) {
      console.log("WARNING: This DID has been deactivated!");
    }
  } catch (error: any) {
    if (error.message.includes("DIDNotFound")) {
      console.error("Error: DID not found in the registry.");
    } else {
      console.error("Error resolving DID:", error.message);
    }
    process.exit(1);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
