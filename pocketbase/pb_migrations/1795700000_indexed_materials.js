/// <reference path="../pb_data/types.d.ts" />

// The Course Copilot reads each file once (ADR-017). `indexed` says that all of the file's passages are stored, so a file
// whose reading was interrupted is read again. Hidden: only the API uses it.
migrate(
  (app) => {
    const materials = app.findCollectionByNameOrId("materials");
    materials.fields.add(new BoolField({ name: "indexed", hidden: true }));
    app.save(materials);
  },
  (app) => {
    const materials = app.findCollectionByNameOrId("materials");
    materials.fields.removeByName("indexed");
    app.save(materials);
  },
);
