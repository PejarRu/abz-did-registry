import { ethers } from "hardhat";
import fs from "fs";
import path from "path";

/**
 * @title Deploy Script
 * @dev Deploys the ABZDID contract to the configured network.
 * 
 * Usage:
 *   Local Hardhat node: npx ts-node scripts/deploy.ts
 *   Sepolia testnet:   npx ts-node scripts/deploy.ts --network sepolia
 * 
 * After deployment, the contract address is saved to deployment.json
 * so other scripts can read it automatically.
 */
async function main() {
  console.log("Deploying ABZDID contract...");
  console.log(`Network: ${hre.network.name}`);
  console.log("");

  const ABZDID = await ethers.getContractFactory("ABZDID");
  const abzDid = await ABZDID.deploy();

  await abzDid.waitForDeployment();

  const address = await abzDid.getAddress();

  // Save deployment info to deployment.json
  const deploymentPath = path.join(__dirname, "..", "deployment.json");
  const deployment = {
    address: address,
    network: hre.network.name,
    deployedAt: new Date().toISOString(),
    transactionHash: (await abzDid.deploymentTransaction()?.wait())?.hash || "pending"
  };

  fs.writeFileSync(deploymentPath, JSON.stringify(deployment, null, 2));

  console.log("\n========================================");
  console.log("ABZDID Contract Deployed Successfully!");
  console.log("========================================");
  console.log(`Contract Address: ${address}`);
  console.log(`Network: ${hre.network.name}`);
  console.log(`Deployment saved: ${deploymentPath}`);
  console.log("========================================\n");

  console.log("You can now use the contract with other scripts:");
  console.log(`  npx ts-node scripts/create.ts --tag "banking" --uri "ipfs://..." --hash "0x..."`);
  console.log(`  npx ts-node scripts/resolve.ts --did 0x...`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
