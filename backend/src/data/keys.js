// Single-table design: every item has PK + SK; four global secondary indexes answer the other queries.
// Full explanation and access patterns: docs/data-model.md
//
//  Item           PK                 SK                         GSI keys
//  User           USER#<id>          PROFILE                    GSI2: ROLE#<role> / <createdAt>#<id>
//  Email lock     EMAIL#<email>      LOCK                       (guarantees one account per email)
//  Category       CATEGORY           CAT#<code>
//  Incident       INC#<id>           META                       GSI2: STATUS#<status> / <createdAt>
//                                                               GSI3: OPERATOR#<id> / <createdAt>   (once assigned)
//                                                               GSI4: GEO#<geohash6> / <createdAt>
//  Report         INC#<id>           REPORT#<at>#<reportId>     GSI1: CITIZEN#<id> / <at>
//  Event          INC#<id>           EVENT#<at>#<n>
//  Comment        INC#<id>           COMMENT#<at>#<commentId>
//  Photo          PHOTO#<s3 key>     META
//  Notification   USER#<id>          NOTIF#<at>#<notifId>
export const GSI = { CITIZEN: 'GSI1', STATUS_ROLE: 'GSI2', OPERATOR: 'GSI3', GEO: 'GSI4' };

export const userKey = (id) => ({ PK: `USER#${id}`, SK: 'PROFILE' });
export const emailKey = (email) => ({ PK: `EMAIL#${email.toLowerCase()}`, SK: 'LOCK' });
export const categoryKey = (code) => ({ PK: 'CATEGORY', SK: `CAT#${code}` });
export const incidentKey = (id) => ({ PK: `INC#${id}`, SK: 'META' });
export const photoKey = (key) => ({ PK: `PHOTO#${key}`, SK: 'META' });

export const statusPk = (status) => `STATUS#${status}`;
export const rolePk = (role) => `ROLE#${role}`;
export const operatorPk = (id) => `OPERATOR#${id}`;
export const geoPk = (cell) => `GEO#${cell}`;
export const citizenPk = (id) => `CITIZEN#${id}`;

// Strip the storage keys before sending an item to the browser.
export function clean(item) {
  if (!item) return item;
  const { PK, SK, GSI1PK, GSI1SK, GSI2PK, GSI2SK, GSI3PK, GSI3SK, GSI4PK, GSI4SK, type, ...rest } = item;
  return rest;
}
