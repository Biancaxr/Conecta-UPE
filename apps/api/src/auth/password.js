import {promisify} from 'node:util';
import {randomBytes,scrypt as scryptCallback,timingSafeEqual} from 'node:crypto';

const scrypt=promisify(scryptCallback);
const parameters={N:16384,r:8,p:1,maxmem:64*1024*1024};
const keyLength=64;

export async function hashPassword(password,salt=randomBytes(16)){
  if(typeof password!=='string'||password.length<12)throw new Error('Password must contain at least 12 characters');
  const derived=await scrypt(password,salt,keyLength,parameters);
  return `scrypt$${parameters.N}$${parameters.r}$${parameters.p}$${salt.toString('base64')}$${derived.toString('base64')}`;
}

export async function verifyPassword(password,encoded){
  try{
    const [algorithm,n,r,p,saltValue,hashValue]=String(encoded).split('$');
    if(algorithm!=='scrypt'||!n||!r||!p||!saltValue||!hashValue)return false;
    const expected=Buffer.from(hashValue,'base64');
    const actual=await scrypt(password,Buffer.from(saltValue,'base64'),expected.length,{
      N:Number(n),r:Number(r),p:Number(p),maxmem:64*1024*1024
    });
    return expected.length===actual.length&&timingSafeEqual(expected,actual);
  }catch{return false;}
}
