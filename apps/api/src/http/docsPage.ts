/** The readable page of the API contract. The viewer is pinned by version and hash, so a changed file on the CDN does not run. */
export const docsPage = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>ClassPulse Campus API</title>
  </head>
  <body>
    <script
      id="api-reference"
      data-url="openapi.json"
      data-configuration='{"showDeveloperTools":"never","agent":{"disabled":true},"telemetry":false}'
    ></script>
    <script
      src="https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.89.0/dist/browser/standalone.js"
      integrity="sha384-xe2T/vWpnA8/GyHv6E94/qAF/Ajwj9UzVI2Q5fRon0voFzu5RRIIc+3+XDsFp5zB"
      crossorigin="anonymous"
    ></script>
  </body>
</html>`;
