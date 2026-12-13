const path = require('path');
const { createFishingServer } = require('./lib/gameServer.js');

const PORT = process.env.PORT || 3000;

const server = createFishingServer({
  publicDir: path.join(__dirname, 'public'),
  dataDir: path.join(__dirname, 'data'),
  serveStatic: true
});

server.listen(PORT, () => {
  console.log(`How to Fish: Sunny Beach server running at http://localhost:${PORT}`);
});
