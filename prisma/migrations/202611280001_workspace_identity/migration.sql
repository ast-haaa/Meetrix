ALTER TABLE "User" ADD COLUMN "passwordHash" TEXT;
ALTER TABLE "AdminAuditLog" ADD COLUMN "organizationId" TEXT;
CREATE INDEX "AdminAuditLog_organizationId_idx" ON "AdminAuditLog" ("organizationId");

CREATE TABLE "WorkspaceSession" (
  "tokenHash" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "expiresAt" DATETIME NOT NULL,
  FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "WorkspaceSession_userId_idx" ON "WorkspaceSession" ("userId");
CREATE INDEX "WorkspaceSession_expiresAt_idx" ON "WorkspaceSession" ("expiresAt");

INSERT OR IGNORE INTO "UserOrganization" ("id", "userId", "organizationId", "role")
SELECT lower(hex(randomblob(16))), o."userId", o."organizationId", 'MEMBER'
FROM "Owner" AS o
WHERE o."userId" IS NOT NULL;
