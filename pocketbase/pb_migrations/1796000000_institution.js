/// <reference path="../pb_data/types.d.ts" />

// The institution (F15, ADR-023): teaching assistants, department heads and the calendar feed.

migrate(
  (app) => {
    const lecturerOnly = /([\w.]*)lecturer = @request\.auth\.id/g;
    const courses = app.findCollectionByNameOrId("courses");
    courses.fields.add(new RelationField({ name: "assistants", collectionId: app.findCollectionByNameOrId("users").id, maxSelect: 20, cascadeDelete: false }));
    courses.fields.add(new TextField({ name: "department", max: 80 }));
    // Whoever has it reads the course's calendar without signing in.
    courses.fields.add(new TextField({ name: "calendar_key", max: 64, hidden: true }));
    app.save(courses);

    // Whoever the rules let in as the course's lecturer gets company: its teaching assistants.
    for (const c of app.findAllCollections("base")) {
      let changed = false;
      for (const rule of ["listRule", "viewRule"]) {
        if (!c[rule] || !c[rule].match(lecturerOnly)) continue;
        c[rule] = c[rule].replace(lecturerOnly, "($1lecturer = @request.auth.id || $1assistants.id ?= @request.auth.id)");
        changed = true;
      }
      if (changed) app.save(c);
    }

    app.save(
      new Collection({
        type: "base",
        name: "department_heads",
        fields: [
          { type: "relation", name: "user", collectionId: app.findCollectionByNameOrId("users").id, maxSelect: 1, cascadeDelete: true, required: true },
          { type: "text", name: "department", required: true, max: 80 },
        ],
        indexes: ["CREATE UNIQUE INDEX idx_department_heads_user ON department_heads (user)"],
      }),
    );
  },
  (app) => {
    const staff = /\(([\w.]*)lecturer = @request\.auth\.id \|\| [\w.]*assistants\.id \?= @request\.auth\.id\)/g;
    app.delete(app.findCollectionByNameOrId("department_heads"));
    for (const c of app.findAllCollections("base")) {
      let changed = false;
      for (const rule of ["listRule", "viewRule"]) {
        if (!c[rule] || !c[rule].match(staff)) continue;
        c[rule] = c[rule].replace(staff, "$1lecturer = @request.auth.id");
        changed = true;
      }
      if (changed) app.save(c);
    }
    const courses = app.findCollectionByNameOrId("courses");
    for (const f of ["assistants", "department", "calendar_key"]) courses.fields.removeByName(f);
    app.save(courses);
  },
);
