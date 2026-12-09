import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import {pool} from '@crm/database';
import {registerAuthRoutes} from './auth/routes.js';
import {HttpError} from './http-error.js';
import {registerPeopleRoutes} from './people/routes.js';
import {registerUserRoutes} from './users/routes.js';
import {registerOperationsRoutes} from './operations/routes.js';
import {registerJobRoutes} from './jobs/routes.js';
import {registerCampaignRoutes} from './campaigns/routes.js';
import {registerInstitutionRoutes} from './institution/routes.js';
import {registerDemoRoutes} from './demo/routes.js';
import {registerCentralRoutes} from './central/routes.js';
import {registerPortalRoutes} from './central/portal.js';

/** Monta a API sem abrir a porta: usado pelo servidor e pelos testes (app.inject). */
export async function buildApp({logger={level:process.env.LOG_LEVEL||'info'}}={}){
  const app=Fastify({logger,trustProxy:process.env.TRUST_PROXY==='true'});

  await app.register(helmet,{contentSecurityPolicy:false});
  await app.register(cookie);
  await app.register(cors,{
    origin:process.env.CORS_ORIGIN?.split(',').map(value=>value.trim()).filter(Boolean)||false,
    credentials:true
  });
  await registerAuthRoutes(app);
  await registerPeopleRoutes(app);
  await registerUserRoutes(app);
  await registerOperationsRoutes(app);
  await registerJobRoutes(app);
  await registerCampaignRoutes(app);
  await registerInstitutionRoutes(app);
  await registerDemoRoutes(app);
  await registerCentralRoutes(app);
  await registerPortalRoutes(app);

  app.get('/health',async()=>({status:'ok',service:'api'}));

  app.get('/ready',async(_request,reply)=>{
    try{
      await pool.query('SELECT 1');
      return {status:'ready',database:'postgres'};
    }catch(error){
      app.log.error(error,'Database readiness check failed');
      return reply.code(503).send({status:'unavailable'});
    }
  });

  app.get('/v1/system/status',async()=>{
    const {rows:[status]}=await pool.query(`
      SELECT
        (SELECT count(*)::int FROM schema_migrations) AS migrations,
        (SELECT count(*)::int FROM jobs WHERE status='pending') AS pending_jobs,
        (SELECT count(*)::int FROM jobs WHERE status='failed') AS failed_jobs
    `);
    return {service:'UPE Conecta API',database:'postgres',...status};
  });

  app.setNotFoundHandler((_request,reply)=>reply.code(404).send({error:'not_found'}));
  app.setErrorHandler((error,_request,reply)=>{
    // Regras de negócio: mensagem em português, mostrada pela tela.
    if(error instanceof HttpError)return reply.code(error.statusCode).send({error:error.code,message:error.message});
    if(error.validation)return reply.code(400).send({error:'invalid_request',message:'Os dados enviados não têm o formato esperado.'});
    app.log.error(error);
    const status=error.statusCode&&error.statusCode<500?error.statusCode:500;
    reply.code(status).send({error:status>=500?'internal_error':'invalid_request'});
  });

  return app;
}
