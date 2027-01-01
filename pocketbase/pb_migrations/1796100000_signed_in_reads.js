/// <reference path="../pb_data/types.d.ts" />

// Every read needs a signed-in user. To a rule a visitor is a user with an empty id, which equals every empty relation:
// `student = @request.auth.id` was true for a visitor and a student added by hand, and `assistants.id ?= @request.auth.id`
// for a course without assistants.

migrate(
  (app) => {
    const SIGNED_IN = "@request.auth.id != ''";
    for (const c of [...app.findAllCollections("base"), app.findCollectionByNameOrId("users")]) {
      if (c.system) continue;
      for (const rule of ["listRule", "viewRule"]) if (c[rule] && c[rule] !== SIGNED_IN) c[rule] = `${SIGNED_IN} && (${c[rule]})`;
      app.save(c);
    }
  },
  (app) => {
    const wrapped = /^@request\.auth\.id != '' && \((.*)\)$/;
    for (const c of [...app.findAllCollections("base"), app.findCollectionByNameOrId("users")]) {
      if (c.system) continue;
      for (const rule of ["listRule", "viewRule"]) if (c[rule]) c[rule] = c[rule].replace(wrapped, "$1");
      app.save(c);
    }
  },
);
