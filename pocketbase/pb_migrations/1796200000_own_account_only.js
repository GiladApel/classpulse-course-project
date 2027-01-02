/// <reference path="../pb_data/types.d.ts" />

// Every lecturer could list every user with their student number, although no screen needs it: names come from the course's
// own records. And a new user could type any student number that no account had yet, and get that student's rows; the API
// gives the number when they sign in (StudentLinker), so nobody types it.


migrate(
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.listRule = users.viewRule = "@request.auth.id != '' && (id = @request.auth.id)";
    users.updateRule = "id = @request.auth.id && (@request.body.role:isset = false || @request.body.role = role) && (@request.body.student_id:isset = false || @request.body.student_id = student_id)";
    app.save(users);
  },
  (app) => {
    const users = app.findCollectionByNameOrId("users");
    users.listRule = users.viewRule = "@request.auth.id != '' && (id = @request.auth.id || @request.auth.role = 'lecturer')";
    users.updateRule =
      "id = @request.auth.id && (@request.body.role:isset = false || @request.body.role = role) && (@request.body.student_id:isset = false || student_id = '' || @request.body.student_id = student_id)";
    app.save(users);
  },
);
