/** Erro com status HTTP e mensagem pronta para o usuário. */
export class HttpError extends Error{
  constructor(statusCode,code,message){
    super(message);
    this.statusCode=statusCode;
    this.code=code;
  }
}

export const badRequest=message=>new HttpError(400,'invalid_request',message);
export const conflict=message=>new HttpError(409,'conflict',message);
export const notFound=message=>new HttpError(404,'not_found',message);
