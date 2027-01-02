/// <reference path="../pb_data/types.d.ts" />

// Anybody could create an account with a password and choose its role, its student number and somebody else's email,
// because the collection PocketBase starts with lets visitors register. An account now begins only with a Google sign-in,
// which sends no role and no number; an account whose email nobody confirmed cannot sign in (so an email sent along with a
// Google sign-in does not open another person's place on a roster); and deleting an account goes through the API, which
// deletes its data too. Google's profile picture was stored and shown nowhere, so it is not taken any more.

migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.createRule = "@request.context = 'oauth2' && @request.body.role:isset = false && @request.body.student_id:isset = false";
    users.authRule = "verified = true";
    users.deleteRule = null;
    users.oauth2.mappedFields.avatarURL = "";
    app.save(users);
  },
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.createRule = "";
    users.authRule = "";
    users.deleteRule = "id = @request.auth.id";
    users.oauth2.mappedFields.avatarURL = "avatar";
    app.save(users);
  },
);
