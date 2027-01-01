const fs = require('fs');
const path = require('path');
const hre = require('hardhat');
const cryptoService = require('../services/cryptoService');

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const network = await hre.ethers.provider.getNetwork();

  console.log('======================================================');
  console.log('Deploying DigitalBallot Smart Contract');
  console.log(`Network: ${network.name} (chainId: ${network.chainId})`);
  console.log(`Deployer: ${deployer.address}`);
  console.log('======================================================');

  const DigitalBallot = await hre.ethers.getContractFactory('DigitalBallot');
  const contract = await DigitalBallot.deploy(deployer.address);
  await contract.waitForDeployment();

  const contractAddress = await contract.getAddress();
  const deployTx = contract.deploymentTransaction();

  console.log(`DigitalBallot deployed at: ${contractAddress}`);
  console.log(`Deployment Tx Hash: ${deployTx ? deployTx.hash : 'N/A'}`);

  // Save compiled ABI + deployment metadata to backend/contracts/DigitalBallot.json
  const artifact = await hre.artifacts.readArtifact('DigitalBallot');
  const outputPath = path.join(__dirname, '..', 'contracts', 'DigitalBallot.json');
  const exportData = {
    contractName: artifact.contractName,
    abi: artifact.abi,
    address: contractAddress,
    chainId: Number(network.chainId),
    networkName: network.name,
    deployedAt: new Date().toISOString(),
    deploymentTxHash: deployTx ? deployTx.hash : null,
  };
  fs.writeFileSync(outputPath, JSON.stringify(exportData, null, 2));
  console.log(`Updated ABI & deployment record: ${outputPath}`);

  // Optionally seed Election #1 on local Hardhat networks only when requested or by default on 31337
  const shouldSeed = process.env.SEED_DEMO_ELECTION !== 'false' && Number(network.chainId) === 31337;
  if (shouldSeed) {
    console.log('\nProvisioning RSA-OAEP-SHA256 election key pair for Election #1...');
    const keyPair = cryptoService.generateElectionKeyPair();
    const keysDir = path.join(__dirname, '..', 'keys');
    fs.mkdirSync(keysDir, { recursive: true });

    // Protect private key at rest using AES-256-GCM + PBKDF2-SHA256 (or raw PEM for local ceremony file if explicitly requested)
    const keyPassphrase = process.env.ELECTION_KEY_PASSPHRASE || 'LocalDevElectionKey#2026';
    const encryptedKeystore = cryptoService.encryptPrivateKeyAtRest(keyPair.privateKeyPem, keyPassphrase);
    fs.writeFileSync(
      path.join(keysDir, 'election_1_public.pem'),
      keyPair.publicKeyPem
    );
    fs.writeFileSync(
      path.join(keysDir, 'election_1_keystore.json'),
      JSON.stringify(encryptedKeystore, null, 2)
    );
    // Notice: private key is NEVER written to frontend/ or on-chain!

    const latestBlock = await hre.ethers.provider.getBlock('latest');
    const startTime = latestBlock.timestamp + 2;
    const endTime = startTime + 7 * 24 * 60 * 60; // 7 days window
    const title = 'Classroom Election 2026';
    const electionRecordHash = cryptoService.computeElectionRecordHash({
      electionId: 1,
      title,
      startTime,
      endTime,
      publicKeyHash: keyPair.publicKeyHash,
    });

    const createTx = await contract.createElection(
      title,
      electionRecordHash,
      keyPair.publicKeyPem,
      keyPair.publicKeyHash,
      startTime,
      endTime
    );
    await createTx.wait();

    console.log('Seeded Election #1 in Created status with 0 candidates.');
    console.log('Admin can now add candidates from the Admin Portal and click Open Voting.');
    console.log(`Public key saved to: backend/keys/election_1_public.pem`);
    console.log(`Encrypted private keystore saved to: backend/keys/election_1_keystore.json`);
    console.log(`Public key SHA-256 hash: ${keyPair.publicKeyHash}`);
    console.log('Note: Private key is encrypted at rest with AES-256-GCM and NEVER placed on-chain or in frontend.');
  }

  console.log('\nNext: set CONTRACT_ADDRESS=' + contractAddress + ' in backend/.env');
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
