/// <reference path="../pb_data/types.d.ts" />

// Daily practice (F13, ADR-022). No rules: a question's right answer and a student's answers go through the API only.
migrate(
  (app) => {
    const relation = (name, collection, more) => ({ type: "relation", name, collectionId: app.findCollectionByNameOrId(collection).id, maxSelect: 1, cascadeDelete: true, ...more });
    app.save(
      new Collection({
        type: "base",
        name: "quiz_questions",
        fields: [
          relation("course", "courses", { required: true }),
          relation("concept", "concepts", { required: true }),
          { type: "text", name: "question", required: true, max: 500 },
          { type: "json", name: "options", required: true, maxSize: 5000 },
          { type: "number", name: "correct_index", min: 0, onlyInt: true },
          { type: "text", name: "explanation", max: 1000 },
          { type: "select", name: "source", required: true, maxSelect: 1, values: ["ai", "lecturer"] },
          { type: "date", name: "created_at", required: true },
        ],
        indexes: ["CREATE INDEX idx_quiz_questions_course ON quiz_questions (course)"],
      }),
    );
    app.save(
      new Collection({
        type: "base",
        name: "practice_answers",
        fields: [
          relation("course", "courses", { required: true }),
          relation("student", "users", { cascadeDelete: false }),
          { type: "text", name: "student_number", required: true, max: 20 },
          // poll:<id> or quiz:<id>
          { type: "text", name: "item", required: true, max: 80 },
          { type: "number", name: "option_index", min: 0, onlyInt: true },
          { type: "bool", name: "correct" },
          // The calendar day in Israel: a question is answered once a day.
          { type: "text", name: "day", required: true, max: 10 },
          { type: "date", name: "answered_at", required: true },
        ],
        indexes: ["CREATE UNIQUE INDEX idx_practice_answers_daily ON practice_answers (course, student_number, day, item)"],
      }),
    );
    app.save(
      new Collection({
        type: "base",
        name: "push_subscriptions",
        fields: [
          relation("user", "users", { required: true }),
          { type: "text", name: "student_number", required: true, max: 20 },
          { type: "text", name: "endpoint", required: true, max: 1000 },
          { type: "text", name: "p256dh", required: true, max: 200 },
          { type: "text", name: "auth", required: true, max: 100 },
          { type: "date", name: "created_at", required: true },
          { type: "text", name: "reminded_day", max: 10 },
        ],
        indexes: ["CREATE UNIQUE INDEX idx_push_subscriptions_endpoint ON push_subscriptions (endpoint)", "CREATE INDEX idx_push_subscriptions_user ON push_subscriptions (user)"],
      }),
    );

    const events = app.findCollectionByNameOrId("learning_events");
    events.fields.getByName("verb").values = ["checked-in", "removed", "lost", "answered", "checked", "graded", "asked", "practiced"];
    events.fields.getByName("object_type").values = ["lesson", "poll", "homework", "course", "question"];
    app.save(events);
  },
  (app) => {
    const events = app.findCollectionByNameOrId("learning_events");
    app.db().newQuery("DELETE FROM learning_events WHERE verb = 'practiced'").execute();
    events.fields.getByName("verb").values = ["checked-in", "removed", "lost", "answered", "checked", "graded", "asked"];
    events.fields.getByName("object_type").values = ["lesson", "poll", "homework", "course"];
    app.save(events);

    for (const name of ["push_subscriptions", "practice_answers", "quiz_questions"]) app.delete(app.findCollectionByNameOrId(name));
  },
);
