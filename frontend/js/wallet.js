/**
 * MetaMask & Ethers.js v6 Wallet Integration Module.
 * Supports Hardhat Localhost (chainId 31337) and Ethereum Sepolia (chainId 11155111).
 */

const WalletManager = (() => {
  let provider = null;
  let signer = null;
  let connectedAddress = null;
  let currentChainId = null;
  let contractMetadata = null;
  let listenersAttached = false;

  const SUPPORTED_NETWORKS = {
    31337: {
      chainIdHex: "0x7a69",
      chainName: "Hardhat Localhost",
      rpcUrls: ["http://127.0.0.1:8545"],
      nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
    },
    11155111: {
      chainIdHex: "0xaa36a7",
      chainName: "Sepolia Test Network",
      rpcUrls: ["https://rpc.sepolia.org"],
      nativeCurrency: { name: "SepoliaETH", symbol: "ETH", decimals: 18 },
      blockExplorerUrls: ["https://sepolia.etherscan.io"],
    },
  };

  function hasMetaMask() {
    return typeof window !== "undefined" && typeof window.ethereum !== "undefined";
  }

  function updateWalletBadges() {
    const label = connectedAddress
      ? `${connectedAddress.slice(0, 6)}...${connectedAddress.slice(-4)}`
      : "Not Connected";
    const netLabel = currentChainId
      ? (SUPPORTED_NETWORKS[currentChainId]?.chainName || `Chain ${currentChainId}`)
      : "—";

    ["dashWalletConnectedAddr", "loginWalletAddr", "adminWalletAddr"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.innerText = label;
    });
    ["dashWalletNetwork", "loginWalletNetwork"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.innerText = netLabel;
    });
  }

  function attachListeners() {
    if (listenersAttached || !hasMetaMask()) return;
    listenersAttached = true;

    window.ethereum.on("accountsChanged", (accounts) => {
      if (!accounts || accounts.length === 0) {
        connectedAddress = null;
        signer = null;
      } else {
        connectedAddress = ethers.getAddress(accounts[0]);
      }
      updateWalletBadges();
    });

    window.ethereum.on("chainChanged", (chainIdHex) => {
      currentChainId = parseInt(chainIdHex, 16);
      updateWalletBadges();
    });
  }

  async function connect() {
    if (!hasMetaMask()) {
      throw new Error("MetaMask extension not detected. Install MetaMask in your browser to connect your wallet.");
    }
    if (typeof ethers === "undefined") {
      throw new Error("Ethers.js v6 library failed to load.");
    }

    provider = new ethers.BrowserProvider(window.ethereum);
    await provider.send("eth_requestAccounts", []);
    signer = await provider.getSigner();
    connectedAddress = await signer.getAddress();
    const network = await provider.getNetwork();
    currentChainId = Number(network.chainId);

    attachListeners();
    updateWalletBadges();

    return {
      address: connectedAddress,
      chainId: currentChainId,
      networkName: SUPPORTED_NETWORKS[currentChainId]?.chainName || network.name,
    };
  }

  async function switchNetwork(targetChainId) {
    if (!hasMetaMask()) throw new Error("MetaMask not detected.");
    const cfg = SUPPORTED_NETWORKS[Number(targetChainId)];
    if (!cfg) throw new Error(`Unsupported target chainId: ${targetChainId}`);

    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: cfg.chainIdHex }],
      });
    } catch (err) {
      if (err.code === 4902) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [cfg],
        });
      } else {
        throw err;
      }
    }
    provider = new ethers.BrowserProvider(window.ethereum);
    signer = await provider.getSigner();
    const net = await provider.getNetwork();
    currentChainId = Number(net.chainId);
    updateWalletBadges();
  }

  async function fetchContractMetadata(force = false) {
    if (contractMetadata && !force) return contractMetadata;
    const res = await fetch(`${API_BASE_URL}/elections/network`);
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.message || "Failed to load smart contract network metadata.");
    }
    contractMetadata = { network: data.network, abi: data.abi };
    return contractMetadata;
  }

  async function getWriteContract() {
    if (!connectedAddress || !signer) {
      await connect();
    }
    const meta = await fetchContractMetadata();
    if (!meta.network.contractAddress || !meta.abi || meta.abi.length === 0) {
      throw new Error("DigitalBallot contract is not deployed or configured on the backend.");
    }
    if (meta.network.chainId && Number(currentChainId) !== Number(meta.network.chainId)) {
      if (SUPPORTED_NETWORKS[Number(meta.network.chainId)]) {
        await switchNetwork(meta.network.chainId);
      } else {
        throw new Error(`Please switch MetaMask to chainId ${meta.network.chainId}.`);
      }
    }
    provider = new ethers.BrowserProvider(window.ethereum);
    signer = await provider.getSigner();
    return new ethers.Contract(meta.network.contractAddress, meta.abi, signer);
  }

  function getState() {
    return {
      connected: Boolean(connectedAddress),
      address: connectedAddress,
      chainId: currentChainId,
      networkName: currentChainId ? (SUPPORTED_NETWORKS[currentChainId]?.chainName || `Chain ${currentChainId}`) : "Disconnected",
      signer,
      provider,
    };
  }

  return {
    SUPPORTED_NETWORKS,
    hasMetaMask,
    connect,
    switchNetwork,
    fetchContractMetadata,
    getWriteContract,
    getState,
    updateWalletBadges,
  };
})();
