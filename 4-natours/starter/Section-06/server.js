const mongoose = require('mongoose');
const dotenv = require('dotenv');
const dns = require('dns');

dns.setServers(['8.8.8.8', '1.1.1.1']);

process.on('uncaughtException', (err) => {
  console.log(`UNHANDLED EXCEPTION!, Shutting down...`);
  console.log(err.name, err.message);
  process.exit(1);
});

dotenv.config({ path: './config.env' });
const app = require('./app');

const DB = process.env.DEV_REMOTE_DATABASE.replace(
  '<db_password>',
  process.env.DATABASE_PASSWORD,
);
mongoose
  .connect(DB)
  .then(() => {
    console.log(`Development DB connected successfully`);
  })
  .catch((err) => {
    console.log(`DB connection failed: ${err}`);
    throw err;
  });

const PORT = process.env.PORT || 3000;
const server = app.listen(PORT, () =>
  console.log(`Server is listening on port: ${PORT}...`),
);

// console.log(process.env);

process.on('unhandledRejection', (err) => {
  console.log(`UNHANDLED REJECTION!, Shutting down...`);
  console.log(err.name, err.message);
  server.close(() => {
    process.exit(1);
  });
});
