export class CatalogueError extends Error {
  constructor(readonly code:string, readonly status=400, readonly field?:string, readonly row?:number) {
    super(code);
  }
}

