import {closeDatabase} from '@crm/database';
import {buildApp} from './app.js';

const app=await buildApp();

const shutdown=async signal=>{
  app.log.info({signal},'Shutting down');
  await app.close();
  await closeDatabase();
  process.exit(0);
};
process.once('SIGINT',()=>shutdown('SIGINT'));
process.once('SIGTERM',()=>shutdown('SIGTERM'));

const port=Number(process.env.API_PORT||3000);
await app.listen({host:'0.0.0.0',port});
