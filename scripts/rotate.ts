import { ethers } from "hardhat";
import fs from "fs";
import path from "path";

/**
 * @title Rotate Controller Script
 * @dev Rotates the controller of a DID to a new address.
 * 
 * Usage:
 *   npx ts-node scripts/rotate.ts --did <hex-did> --newController <address>
 */
async function main() {
  const args = process.argv.slice(2);
  const didArg = args.find(arg => arg.startsWith("--did="));
  const controllerArg = args.find(arg => arg.startsWith("--newController="));
  
  if (!didArg || !controllerArg) {
    console.log("Usage: npx ts-node scripts/rotate.ts --did <hex-did> --newController <address>");
    console.log("");
    console.log("Arguments:");
    console.log("  --did           The DID identifier (bytes32 in hex format)");
    console.log("  --newController The new controller address");
    process.exit(1);
  }
  
  const didId = didArg.split("=")[1];
  const newController = controllerArg.split("=")[1];
  
  if (!didId.startsWith("0x") || didId.length !== 66) {
    console.error("Error: Invalid DID ID format.");
    process.exit(1);
  }
  
  if (!ethers.isAddress(newController)) {
    console.error("Error: Invalid address format.");
    process.exit(1);
  }
  
  console.log("Rotating DID controller...");
  console.log(`  DID ID: ${didId}`);
  console.log(`  New Controller: ${newController}`);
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
    const tx = await abzDid.rotateController(didId, newController);
    console.log("Transaction submitted:", tx.hash);
    const receipt = await tx.wait();
    
    console.log("\n========================================");
    console.log("Controller Rotated Successfully!");
    console.log("========================================");
    console.log(`Transaction Hash: ${receipt.hash}`);
    console.log(`Block Number: ${receipt.blockNumber}`);
    console.log("========================================\n");
  } catch (error: any) {
    console.error("Error rotating controller:", error.message);
    process.exit(1);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
