# db

The Prisma client (`client.ts`) and the queries of the app. Every query on a tenant table names its `companyId`; `scope.ts` refuses one that does not. A read that needs feature logic goes to `server/read-models` (docs/ARCHITECTURE.md).
