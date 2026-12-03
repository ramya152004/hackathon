const app = require('./src/app');
const { dataStore } = require('./src/store/dataStore');

const PORT = process.env.PORT || 3000;

if (require.main === module) {
  dataStore.initDatabase().then(() => {
    app.listen(PORT, () => {
      console.log(`[CertiFlow API] Running on http://localhost:${PORT}`);
    });
  });
}

module.exports = app;
