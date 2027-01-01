const fs = require('fs');
const path = require('path');
const { ethers } = require('ethers');

const CONTRACT_JSON_PATH = path.join(__dirname, '..', 'contracts', 'DigitalBallot.json');

let provider = null;
let relayerWallet = null;
let managedSigner = null;
let readContract = null;
let writeContract = null;
let isLiveBlockchain = false;
let currentNetworkInfo = {
  connected: false,
  networkName: 'disconnected',
  chainId: null,
  contractAddress: null,
  hasSigner: false,
  rpcUrl: null,
};

function loadContractArtifact() {
  if (!fs.existsSync(CONTRACT_JSON_PATH)) {
    return { abi: [], address: null, chainId: null };
  }
  try {
    return JSON.parse(fs.readFileSync(CONTRACT_JSON_PATH, 'utf8'));
  } catch (err) {
    console.error(`[Blockchain] Failed to read DigitalBallot.json: ${err.message}`);
    return { abi: [], address: null, chainId: null };
  }
}

/**
 * Initializes connection to Hardhat local node, Sepolia, or any configured EVM RPC.
 * Never fabricates transactions or simulates blockchain state.
 */
async function initBlockchain() {
  const artifact = loadContractArtifact();
  const rpcUrl = process.env.RPC_URL || process.env.SEPOLIA_RPC_URL || '';
  const contractAddress = process.env.CONTRACT_ADDRESS || artifact.address || '';
  const privateKey = process.env.RELAYER_PRIVATE_KEY || process.env.DEPLOYER_PRIVATE_KEY || '';

  if (!rpcUrl || !contractAddress || !artifact.abi || artifact.abi.length === 0) {
    isLiveBlockchain = false;
    currentNetworkInfo = {
      connected: false,
      networkName: 'not-configured',
      chainId: artifact.chainId || null,
      contractAddress: contractAddress || null,
      hasSigner: false,
      rpcUrl: rpcUrl || null,
    };
    console.warn('[Blockchain] RPC_URL or deployed CONTRACT_ADDRESS not configured.');
    console.warn('[Blockchain] Run: npx hardhat node && npm run deploy:local, then set RPC_URL & CONTRACT_ADDRESS in backend/.env');
    return currentNetworkInfo;
  }

  try {
    provider = new ethers.JsonRpcProvider(rpcUrl);
    const network = await provider.getNetwork();
    const code = await provider.getCode(contractAddress);
    if (!code || code === '0x') {
      throw new Error(`No contract bytecode found at ${contractAddress} on chainId ${network.chainId}`);
    }

    readContract = new ethers.Contract(contractAddress, artifact.abi, provider);

    if (privateKey && /^0x[0-9a-fA-F]{64}$/.test(privateKey.trim())) {
      const baseWallet = new ethers.Wallet(privateKey.trim(), provider);
      relayerWallet = baseWallet;
      managedSigner = new ethers.NonceManager(baseWallet);
      writeContract = new ethers.Contract(contractAddress, artifact.abi, managedSigner);
    } else {
      relayerWallet = null;
      managedSigner = null;
      writeContract = null;
    }

    isLiveBlockchain = true;
    currentNetworkInfo = {
      connected: true,
      networkName: network.name === 'unknown' && Number(network.chainId) === 31337 ? 'Hardhat Localhost' : network.name,
      chainId: Number(network.chainId),
      contractAddress,
      hasSigner: Boolean(writeContract),
      signerAddress: relayerWallet ? relayerWallet.address : null,
      rpcUrl: rpcUrl.replace(/\/\/[^@]+@/, '//***@'),
      deploymentTxHash: artifact.deploymentTxHash || null,
    };

    console.log(`[Blockchain] Connected to ${currentNetworkInfo.networkName} (chainId: ${currentNetworkInfo.chainId})`);
    console.log(`[Blockchain] DigitalBallot contract verified at: ${contractAddress}`);
    if (writeContract) {
      console.log(`[Blockchain] Authority signer ready: ${relayerWallet.address}`);
    } else {
      console.log('[Blockchain] Read-only mode (no RELAYER_PRIVATE_KEY configured). Clients sign transactions via MetaMask.');
    }
    return currentNetworkInfo;
  } catch (err) {
    isLiveBlockchain = false;
    readContract = null;
    writeContract = null;
    currentNetworkInfo = {
      connected: false,
      networkName: 'unreachable',
      chainId: artifact.chainId || null,
      contractAddress: contractAddress || null,
      hasSigner: false,
      error: err.message,
    };
    console.warn(`[Blockchain] Connection failed: ${err.message}`);
    return currentNetworkInfo;
  }
}

const getBallotContract = () => writeContract || readContract;
const getReadContract = () => readContract;
const getWriteContract = () => writeContract;
const getProvider = () => provider;
const getRelayerWallet = () => relayerWallet;
const getManagedSigner = () => managedSigner;
const getIsLiveBlockchain = () => isLiveBlockchain;
const getNetworkInfo = () => ({ ...currentNetworkInfo });
const getContractAbi = () => loadContractArtifact().abi || [];

module.exports = {
  initBlockchain,
  getBallotContract,
  getReadContract,
  getWriteContract,
  getProvider,
  getRelayerWallet,
  getManagedSigner,
  getIsLiveBlockchain,
  getNetworkInfo,
  getContractAbi,
  CONTRACT_JSON_PATH,
};
