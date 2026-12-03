# Identity and access

## What it does

- Keycloak authenticates the five roles in the local realm.
- The browser uses OIDC authorization code flow with PKCE.
- The API validates a bearer token and maps realm roles to Spring authorities.
- A signed-in account gets a local user row that business records can reference.
- A token's role and the caller's application relationships determine which records are visible.

## How it works

1. [`AuthService.login`](../../tutor-web/libs/auth/src/lib/auth.service.ts) starts the Keycloak redirect. [`AuthService.start`](../../tutor-web/libs/auth/src/lib/auth.service.ts) initializes discovery and completes sign-in when the browser returns.
2. [`SecurityConfig.apiSecurityFilterChain`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/identity/config/SecurityConfig.java) installs JWT resource-server authentication. [`RealmRoleConverter.convert`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/identity/service/RealmRoleConverter.java) turns supported entries under `realm_access.roles` into `ROLE_*` authorities.
3. [`CurrentUserArgumentResolver.resolveArgument`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/identity/web/CurrentUserArgumentResolver.java) calls [`JwtCurrentUserProvider.currentUser`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/identity/service/JwtCurrentUserProvider.java). That provider maps the token into local identity data and calls [`UserProvisioningService.provision`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/identity/service/UserProvisioningService.java).
4. [`MeController.me`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/identity/web/MeController.java) returns the current local identity. When the caller requests a student's record, [`StudentAccessPolicy.requireStudentAccess`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/identity/service/StudentAccessPolicy.java) can hide it behind `404`. Course-scoped requests also check [`CourseAccessPolicy.requireStudentAccess`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/course/service/CourseAccessPolicy.java).

## Key code to read first

- [`AuthService`](../../tutor-web/libs/auth/src/lib/auth.service.ts)
- [`SecurityConfig`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/identity/config/SecurityConfig.java)
- [`UserProvisioningService`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/identity/service/UserProvisioningService.java)
- [`StudentAccessPolicy`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/identity/service/StudentAccessPolicy.java)
- [`CourseAccessPolicy`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/course/service/CourseAccessPolicy.java)

## Why this design

Keycloak owns sign-in and token issuance. The API owns permissions that depend on course membership, school and assigned relationships. Building password login would mean operating account recovery, credential storage and token issuance. Encoding every guardian or tutor relationship in tokens would make application relationships depend on token refresh. Local UUIDs keep that data in application tables. See [ADR 0005](../adr/0005-keycloak-resource-server.md).

## What can go wrong and how the code handles it

An invalid bearer token fails at the filter chain. The API also requires exactly one recognized application role on its authenticated routes. A signed-in tutor trying to inspect an unassigned student reaches an ownership check and gets the same `404` as an unknown student. See [`SecurityConfig.exactlyOneRole`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/identity/config/SecurityConfig.java) and [`StudentAccessPolicy.requireStudentAccess`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/identity/service/StudentAccessPolicy.java).

## What I would change at larger scale

I would add district identity federation and define how school and app roles are provisioned, changed and revoked. A centralized identity audit trail would help diagnose lifecycle changes. Course and relationship checks would still run for each protected lookup.

## Interview questions

1. **What does PKCE add?** The browser starts the request with a challenge and proves possession of its verifier when redeeming the code. Start at [`AuthService.login`](../../tutor-web/libs/auth/src/lib/auth.service.ts).
2. **Where does `ROLE_TEACHER` come from?** [`RealmRoleConverter.convert`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/identity/service/RealmRoleConverter.java) maps recognized Keycloak realm roles to Spring authorities.
3. **Why have a local user row after OIDC sign-in?** Course enrolment, tutoring and grades need stable relational identifiers. [`UserProvisioningService.provision`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/identity/service/UserProvisioningService.java) maps the external subject to the local row.
4. **Why have a relationship table in addition to roles?** A tutor role grants an operation type. The relationship identifies the students that tutor can see. See [`StudentAccessPolicy.canSeeStudent`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/identity/service/StudentAccessPolicy.java).
5. **Failure. A token has two supported application roles. What happens?** [`SecurityConfig.exactlyOneRole`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/identity/config/SecurityConfig.java) denies the authenticated route because no single application role can be selected.
6. **Failure. A parent guesses the ID of an unrelated student. What is returned?** [`StudentAccessPolicy.requireStudentAccess`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/identity/service/StudentAccessPolicy.java) hides the record with `404`.
7. **How does a controller obtain a typed caller?** [`CurrentUserArgumentResolver.resolveArgument`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/identity/web/CurrentUserArgumentResolver.java) resolves the authenticated request to a `CurrentUser`.
8. **Why check course access as well as a tutor or guardian link?** The student also needs to belong to the relevant course. See [`CourseAccessPolicy.canSeeStudent`](../../tutor-api/src/main/java/io/github/samarthshubham/tutor/course/service/CourseAccessPolicy.java).
