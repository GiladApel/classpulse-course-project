/// <reference path="../pb_data/types.d.ts" />

// The concept map (F12, ADR-018). No rules: the API serves each student their own map and the lecturer the class's.
// `concepts.key` is the term as first proposed, so a renamed or removed concept is not proposed again.
migrate(
  (app) => {
    const relation = (name, collection, more) => ({ type: "relation", name, collectionId: app.findCollectionByNameOrId(collection).id, maxSelect: 1, cascadeDelete: false, ...more });
    app.save(
      new Collection({
        type: "base",
        name: "concepts",
        fields: [
          relation("course", "courses", { required: true, cascadeDelete: true }),
          { type: "text", name: "key", required: true, max: 120 },
          { type: "text", name: "name", required: true, max: 200 },
          { type: "text", name: "explanation", max: 2000 },
          { type: "select", name: "status", required: true, maxSelect: 1, values: ["proposed", "accepted", "removed"] },
          relation("session", "sessions"),
        ],
        indexes: ["CREATE UNIQUE INDEX idx_concepts_key ON concepts (course, key)"],
      }),
    );
    app.save(
      new Collection({
        type: "base",
        name: "concept_tags",
        fields: [
          relation("course", "courses", { required: true, cascadeDelete: true }),
          // poll:<id>, practice:<id> or homework:<assignment>:<section>
          { type: "text", name: "item", required: true, max: 80 },
          relation("concepts", "concepts", { maxSelect: 20 }),
          { type: "select", name: "source", required: true, maxSelect: 1, values: ["ai", "lecturer"] },
          { type: "text", name: "text_hash", required: true, max: 40 },
          { type: "json", name: "offered", maxSize: 50000 },
        ],
        indexes: ["CREATE UNIQUE INDEX idx_concept_tags_item ON concept_tags (course, item)"],
      }),
    );
  },
  (app) => {
    app.delete(app.findCollectionByNameOrId("concept_tags"));
    app.delete(app.findCollectionByNameOrId("concepts"));
  },
);
