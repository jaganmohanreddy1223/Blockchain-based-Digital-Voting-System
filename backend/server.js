const express = require('express');
const cors = require('cors');
const path = require('path');
const os = require('os');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const { connectDB, getIsConnected } = require('./config/db');
const { initBlockchain, getNetworkInfo } = require('./config/blockchain');
const { STORE_PATH } = require('./config/persistentStore');
const errorHandler = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const candidateRoutes = require('./routes/candidateRoutes');
const electionRoutes = require('./routes/electionRoutes');
const voteRoutes = require('./routes/voteRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();
const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || '0.0.0.0';

app.set('trust proxy', 1);

app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use((req, res, next) => {
  if (req.headers['access-control-request-private-network']) {
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
  }
  next();
});
app.use(express.json({ limit: '2mb' }));

// Request logger (avoids logging request bodies, keys, or personal info)
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`);
  next();
});

app.use(express.static(path.join(__dirname, '../frontend')));

app.get('/api/v1/health', (req, res) => {
  const net = getNetworkInfo();
  res.status(200).json({
    status: 'online',
    timestamp: new Date(),
    service: 'Blockchain-Based Secure Digital Voting System API',
    version: '3.0.0',
    database: getIsConnected() ? 'MongoDB (Connected)' : `Persistent File Store (${path.basename(STORE_PATH)})`,
    blockchain: net.connected ? `${net.networkName} (chainId ${net.chainId})` : `Disconnected (${net.networkName})`,
    contractAddress: net.contractAddress,
  });
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/candidates', candidateRoutes);
app.use('/api/v1/elections', electionRoutes);
app.use('/api/v1/vote', voteRoutes);
app.use('/api/v1/admin', adminRoutes);

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

app.use(errorHandler);

const initServices = async () => {
  await connectDB();
  await initBlockchain();
};

app.initServices = initServices;

const getLocalNetworkUrl = () => {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return `http://${iface.address}:${PORT}`;
      }
    }
  }
  return null;
};

const startServer = async () => {
  await initServices();

  app.listen(PORT, HOST, () => {
    const lanUrl = getLocalNetworkUrl();
    console.log(`\n======================================================`);
    console.log(`Voting System Running Locally : http://localhost:${PORT}`);
    if (lanUrl) {
      console.log(`Classroom Shared Network URL  : ${lanUrl}/?election=1`);
    }
    console.log(`Health Check                  : http://localhost:${PORT}/api/v1/health`);
    console.log(`======================================================\n`);
  });
};

if (require.main === module) {
  startServer();
}

module.exports = app;
