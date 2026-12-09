/** Registra uma ação no audit_log (somente inserção). `db` pode ser o pool ou um cliente em transação. */
export async function writeAudit(db,request,{action,entityType,entityId=null,details={}}){
  const actor=request.user;
  await db.query(`
    INSERT INTO audit_log(actor_id,actor_label,action,entity_type,entity_id,details,request_id,source_ip)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8)
  `,[actor?.id||null,actor?.name||'Não autenticado',action,entityType,entityId,details,request.id,request.ip]);
}

/** Executa `fn` numa transação e devolve o resultado. */
export async function transaction(pool,fn){
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    const result=await fn(client);
    await client.query('COMMIT');
    return result;
  }catch(error){
    await client.query('ROLLBACK').catch(()=>{});
    throw error;
  }finally{
    client.release();
  }
}
