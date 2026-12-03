const app = require('./app');
const { dataStore } = require('./store/dataStore');

const PORT = process.env.PORT || 3000;

async function start() {
  await dataStore.initDatabase();
  app.listen(PORT, () => {
    console.log(`[CertiFlow API] Server running on http://localhost:${PORT}`);
  });
}

start();
