// Generated from the API's routes by `npm run contract`. Do not edit.
export interface paths {
    "/admin/users": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Find users */
        get: {
            parameters: {
                query?: {
                    q?: string;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            users: components["schemas"]["User"][];
                        };
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/users/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Delete an account with no activity */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Done"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/users/{id}/data": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Delete a student's account with everything stored about them */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            rows: number;
                        };
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/users/{id}/department": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Make the head of a department; an empty name takes it away */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        department?: string | null;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Done"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/admin/users/{id}/role": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Make a lecturer or student */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        /** @enum {string} */
                        role: "student" | "lecturer";
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["User"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/assignments/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Delete homework */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Done"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/assignments/{id}/chart": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Chart of graded hand-ins */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Chart"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/assignments/{id}/checks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Feedback check
         * @description Calls the AI: at most 20 times in 10 minutes and 100 a day for one user, over all such routes.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "multipart/form-data": {
                        /** @description One PDF, or up to 10 photos; up to 20 MB together */
                        files: string[];
                    };
                };
            };
            responses: {
                /** @description Accepted; the work goes on in the background */
                202: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Submission"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/assignments/{id}/guide/retry": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Retry a failed rubric
         * @description Calls the AI: at most 20 times in 10 minutes and 100 a day for one user, over all such routes.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Assignment"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/assignments/{id}/handin": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Final hand-in
         * @description Calls the AI: at most 20 times in 10 minutes and 100 a day for one user, over all such routes.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "multipart/form-data": {
                        /** @description One PDF, or up to 10 photos; up to 20 MB together */
                        files: string[];
                    };
                };
            };
            responses: {
                /** @description Accepted; the work goes on in the background */
                202: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Submission"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/assignments/{id}/insights": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Read them */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Insights"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        /**
         * Build common mistakes and similar pairs
         * @description Calls the AI: at most 20 times in 10 minutes and 100 a day for one user, over all such routes.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Insights"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/assignments/{id}/rubric": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The hidden rubric and notes */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Rubric"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        /**
         * Rebuild with new notes
         * @description Calls the AI: at most 20 times in 10 minutes and 100 a day for one user, over all such routes.
         */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        notes?: string | null;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Assignment"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/assignments/{id}/submissions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** All students' checks and hand-ins */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Submission"][];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/attendance/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Remove a record */
        delete: {
            parameters: {
                query?: {
                    reason?: string;
                };
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["AttendanceRecord"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/attendance/{id}/confirm": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Keep a flagged record */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["AttendanceRecord"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/attention": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** How many students may need attention in each of your courses */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Attention"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/calendar/{key}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** A course's weekly meetings and homework due dates as iCalendar; the key comes from the course page */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    key: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description The feed */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "text/calendar": string;
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/challenges/{id}/close": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Close a challenge early */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Verdicts"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/challenges/{id}/responses": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Tap your seat */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        tap?: {
                            x: number;
                            y: number;
                        };
                    };
                };
            };
            responses: {
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Done"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/checkins": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Check in */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        deviceId: string;
                        token: string;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["CheckIn"];
                    };
                };
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["CheckIn"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/concepts/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Rename a concept */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        name: string;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            ok: boolean;
                        };
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        post?: never;
        /** Remove a concept; it is not proposed again */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            ok: boolean;
                        };
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/concepts/{id}/quiz": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** A concept's practice questions, with the answers */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["QuizQuestions"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        /** Publish a practice question */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        correctIndex: number;
                        explanation?: string | null;
                        options: string[];
                        question: string;
                    };
                };
            };
            responses: {
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["QuizQuestion"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/concepts/{id}/quiz/drafts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * AI drafts of practice questions, from the course's published material; nothing is saved
         * @description Calls the AI: at most 20 times in 10 minutes and 100 a day for one user, over all such routes.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["QuizDrafts"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/config": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** What this server offers: export formats and reminders */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["FeatureConfig"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create a course */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        code: string;
                        name: string;
                    };
                };
            };
            responses: {
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Course"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Change the course's code and name */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        code: string;
                        name: string;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Course"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        post?: never;
        /** Delete the course and everything in it (not while a lesson is live) */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Done"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/assignments": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Publish homework
         * @description Calls the AI: at most 20 times in 10 minutes and 100 a day for one user, over all such routes.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "multipart/form-data": {
                        /** Format: date-time */
                        dueAt?: string;
                        /**
                         * Format: binary
                         * @description The homework as a PDF, up to 20 MB
                         */
                        file: string;
                        notes?: string;
                        sessionId?: string;
                        title: string;
                    };
                };
            };
            responses: {
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Assignment"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/assistants": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The course's teaching assistants */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["StaffMember"][];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        /** Add a teaching assistant by the email they sign in with */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        email: string;
                    };
                };
            };
            responses: {
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["StaffMember"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/assistants/{uid}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Remove a teaching assistant */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                    uid: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Done"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/calendar": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** The address of the course's calendar feed, for its members */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            path: string;
                        };
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/coaching": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Report scores across lessons */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["CoachingTrend"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/concept-tags": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Set the concepts of one question; the AI does not change them again */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        conceptIds: string[];
                        item: string;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            ok: boolean;
                        };
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/concepts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The course's concepts, and the questions that exercise them */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ConceptList"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/concepts/accept": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Accept proposed concepts: the ones listed, or all of them */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: {
                content: {
                    "application/json": {
                        ids?: string[];
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            ok: boolean;
                        };
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/copilot": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Ask a question about the course's published material
         * @description Calls the AI: at most 20 times in 10 minutes and 100 a day for one user, over all such routes.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        /**
                         * @description The last questions of this conversation, oldest first, so a follow-up makes sense
                         * @default []
                         */
                        earlier?: string[];
                        question: string;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["CopilotAnswer"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/copilot/topics": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** What students asked in the last seven days, in topics, without names */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["WeeklyTopics"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/daily": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Your practice questions for today, without the answers */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["DailyPractice"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        /** Answer one practice question; the reply marks it */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        key: string;
                        optionIndex: number;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["PracticeResult"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/department": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Share the course's numbers with a department; an empty name stops it */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        department?: string | null;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Done"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/enrollments": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Add one student */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        email?: string | null;
                        name?: string | null;
                        studentNumber?: string | null;
                    };
                };
            };
            responses: {
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Enrollment"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/enrollments/{eid}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Fix a roster email */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    eid: string;
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        email: string;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Enrollment"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        post?: never;
        /** Remove a student */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    eid: string;
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Done"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/grades": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The homework grades as a CSV file for Moodle's grade import */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description The file */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ExportLink"];
                        "text/csv": string;
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/insights": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Who may need attention and why, and how the class knows each concept */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ClassInsights"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/mastery/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Your own concept map */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["OwnConcepts"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/posts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Ask in the course forum */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        /** @default false */
                        anonymous?: boolean;
                        text: string;
                    };
                };
            };
            responses: {
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Post"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/roster": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Import a roster */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: {
                content: {
                    "application/json": {
                        text: string;
                    };
                    "multipart/form-data": {
                        /**
                         * Format: binary
                         * @description Excel or CSV, up to 5 MB
                         */
                        file: string;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["RosterImport"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/signed-in": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The roster students who have an account, with the name they signed in with */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            name: string;
                            studentNumber: string;
                        }[];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/courses/{id}/timetable": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Replace the weekly timetable */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        slots: {
                            ends: string;
                            room?: string | null;
                            starts: string;
                            weekday: number;
                        }[];
                        termEnd?: string | null;
                        termStart?: string | null;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            slots: components["schemas"]["Slot"][];
                        };
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/department": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The courses of the caller's department, in numbers */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["DepartmentReport"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/departments": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The departments a course can be put in */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": string[];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/headcounts/{id}/boxes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Replace the person boxes (before a check used the photo) */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        boxes: components["schemas"]["Box"][];
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Headcount"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/headcounts/{id}/detect": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Run the detection again on the same photo (before a check used it, while the lesson runs)
         * @description Calls the AI: at most 20 times in 10 minutes and 100 a day for one user, over all such routes.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Headcount"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/health": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Liveness */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            ok: boolean;
                        };
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/materials/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Rename a material */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        title: string;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Material"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        post?: never;
        /** Delete material */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Done"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Is the caller an admin, and the department they head */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Me"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me/data": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Everything stored about the caller, as a JSON file */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description The file */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": string;
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/me/link": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Link the caller to roster rows by sign-in email; give them a student key */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["RosterLink"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/polls/{id}/close": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Close and reveal */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["PollResults"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/polls/{id}/open": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Open a draft */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: {
                content: {
                    "application/json": {
                        durationSec?: number | null;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Poll"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/polls/{id}/votes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Vote */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        optionIndex: number;
                    };
                };
            };
            responses: {
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Done"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/polls/drafts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * 3 AI drafts from a slide
         * @description Calls the AI: at most 20 times in 10 minutes and 100 a day for one user, over all such routes.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "multipart/form-data": {
                        /**
                         * Format: binary
                         * @description An image of the slide, up to 10 MB
                         */
                        slide: string;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["PollDrafts"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/posts/{id}/answer": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Write an answer */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        text?: string | null;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Post"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/posts/{id}/answered": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Mark answered */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        answered: boolean;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Post"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/posts/{id}/votes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Upvote */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Done"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/practice/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Delete a review question */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Done"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/quiz/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Delete a practice question */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            ok: boolean;
                        };
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recordings/{id}/coaching": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** The lecturer report */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Coaching"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recordings/{id}/coaching/retry": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Rebuild a failed report
         * @description Calls the AI: at most 20 times in 10 minutes and 100 a day for one user, over all such routes.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Coaching"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recordings/{id}/complete": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Queue processing
         * @description Calls the AI: at most 20 times in 10 minutes and 100 a day for one user, over all such routes.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Accepted; the work goes on in the background */
                202: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Recording"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recordings/{id}/data": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Upload a 50 MB chunk */
        put: {
            parameters: {
                query: {
                    offset: number | null;
                };
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/octet-stream": string;
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Received"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recordings/{id}/publish": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Publish the summary */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        published: boolean;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Recording"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/recordings/{id}/timeline": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Summary timeline with "I'm lost" spikes */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Timeline"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/reminders": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Turn on practice reminders in this browser */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        auth: string;
                        /** Format: uri */
                        endpoint: string;
                        p256dh: string;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            ok: boolean;
                        };
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/reminders/off": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Turn off practice reminders in this browser */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        endpoint: string;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            ok: boolean;
                        };
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/reminders/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Whether this browser gets your practice reminders */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        endpoint: string;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            on: boolean;
                        };
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Start a lesson */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        courseId: string;
                        title?: string | null;
                    };
                };
            };
            responses: {
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Session"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{id}/attendance": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Manual approval */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        note?: string | null;
                        studentName: string;
                        studentNumber: string;
                    };
                };
            };
            responses: {
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["AttendanceRecord"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{id}/challenges": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Launch a Visual Ping */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        afterClass?: boolean;
                        headcountId?: string | null;
                        /** @enum {string} */
                        type: "visual_ping";
                    };
                };
            };
            responses: {
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Challenge"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{id}/comments/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Questions and comments export */
        get: {
            parameters: {
                query: {
                    format: "xlsx" | "csv" | "sheets";
                };
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description The file, or a link to the Google Sheet */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ExportLink"];
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": string;
                        "text/csv": string;
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{id}/confusion": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Confusion level */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Confusion"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{id}/end": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** End a lesson */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Session"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{id}/export": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Attendance export */
        get: {
            parameters: {
                query: {
                    format: "xlsx" | "csv" | "sheets";
                };
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description The file, or a link to the Google Sheet */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ExportLink"];
                        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": string;
                        "text/csv": string;
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{id}/feedback": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Aggregate (from 3 answers) */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["FeedbackSummary"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        /** Anonymous comment */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        comment?: string | null;
                        /** @enum {string} */
                        rating: "clear" | "too_fast" | "too_slow" | "unclear";
                    };
                };
            };
            responses: {
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Done"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{id}/feedback/status": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Can I comment */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["FeedbackStatus"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{id}/headcounts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Class photo → count and boxes
         * @description Calls the AI: at most 20 times in 10 minutes and 100 a day for one user, over all such routes.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "multipart/form-data": {
                        /**
                         * Format: binary
                         * @description An image, up to 15 MB
                         */
                        photo: string;
                    };
                };
            };
            responses: {
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Headcount"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{id}/lost": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** "I'm lost" (the optional note is a separate anonymous post) */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["LostOutcome"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{id}/materials": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Add a file or link */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: {
                content: {
                    "application/json": {
                        title?: string | null;
                        url: string;
                    };
                    "multipart/form-data": {
                        /**
                         * Format: binary
                         * @description Any file, up to 50 MB
                         */
                        file: string;
                        title?: string;
                    };
                };
            };
            responses: {
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Material"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{id}/polls": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create (and open) a poll */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        correctIndex?: number | null;
                        durationSec?: number | null;
                        open?: boolean;
                        options: string[];
                        question: string;
                        /**
                         * @default manual
                         * @enum {string}
                         */
                        source?: "manual" | "ai";
                    };
                };
            };
            responses: {
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Poll"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{id}/posts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Ask in a live lesson */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        /** @default false */
                        anonymous?: boolean;
                        text: string;
                    };
                };
            };
            responses: {
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Post"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{id}/practice": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Publish a review question */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        question: string;
                        /**
                         * @default manual
                         * @enum {string}
                         */
                        source?: "manual" | "ai";
                    };
                };
            };
            responses: {
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["PracticeQuestion"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{id}/practice/drafts": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * AI drafts from the slide deck
         * @description Calls the AI: at most 20 times in 10 minutes and 100 a day for one user, over all such routes.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "multipart/form-data": {
                        /**
                         * Format: binary
                         * @description A PDF or an image, up to 50 MB
                         */
                        deck: string;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["PracticeDrafts"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{id}/qr": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Current QR token */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["QrTicket"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{id}/questions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        /** Questions only after class */
        put: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        paused: boolean;
                    };
                };
            };
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Session"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{id}/recordings": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Start a recording or transcript upload */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": {
                        filename: string;
                        mimeType?: string | null;
                        /** @default 0 */
                        offsetSec?: number;
                        sizeBytes: number;
                    };
                };
            };
            responses: {
                /** @description Created */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["StartedRecording"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/sessions/{id}/themes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * AI grouping of open questions
         * @description Calls the AI: at most 20 times in 10 minutes and 100 a day for one user, over all such routes.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Themes"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/submissions/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** A check or hand-in */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["SubmissionView"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/submissions/{id}/final/retry": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Retry grading
         * @description Calls the AI: at most 20 times in 10 minutes and 100 a day for one user, over all such routes.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    id: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Done */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Submission"];
                    };
                };
                /** @description A refused request: 400 invalid, 401 signed out, 403 not allowed, 404 not found, 409 or 422 a broken rule, 429 too many requests (`Retry-After` says for how many seconds) */
                default: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Error"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        Assignment: {
            courseId: string;
            /** Format: date-time */
            dueAt: string | null;
            guideError: string;
            /** @enum {string} */
            guideStatus: "generating" | "ready" | "failed";
            id: string;
            outline: components["schemas"]["RubricOutline"];
            sessionId: string | null;
            title: string;
        };
        AttendanceRecord: {
            /** Format: date-time */
            checkedInAt: string;
            id: string;
            /** @enum {string} */
            method: "qr" | "manual";
            note: string;
            sessionId: string;
            /** @enum {string} */
            status: "present" | "flagged" | "removed";
            studentName: string;
            studentNumber: string;
        };
        Attention: {
            courseId: string;
            flagged: number;
        }[];
        /** @description Fractions of the photo, from its top left corner */
        Box: {
            h: number;
            w: number;
            x: number;
            y: number;
        };
        Challenge: {
            /** Format: date-time */
            expiresAt: string;
            headcountId: string | null;
            id: string;
            sessionId: string;
            /** Format: date-time */
            startedAt: string;
            /** @enum {string} */
            status: "pending" | "active" | "closed";
            /** @enum {string} */
            type: "visual_ping";
        };
        Chart: {
            graded: number;
            rows: {
                questions: {
                    [key: string]: number;
                };
                sections: {
                    [key: string]: number;
                };
                studentName: string;
                studentNumber: string;
                submissionId: string;
                total: number;
            }[];
        };
        CheckIn: {
            alreadyCheckedIn: boolean;
            record: components["schemas"]["AttendanceRecord"];
            sessionTitle: string;
        };
        ClassInsights: {
            concepts: {
                explanation: string;
                id: string;
                /** @description Mean mastery, 0–1, of the students with enough answers; null when there are none */
                level: number | null;
                name: string;
                students: number;
                /** @description Students below the weak-concept threshold */
                weak: number;
            }[];
            flagged: {
                name: string;
                reasons: {
                    /** @enum {string} */
                    kind: "attendance" | "concept" | "homework";
                    text: string;
                }[];
                studentNumber: string;
            }[];
            /** @description Concepts that wait for the lecturer */
            proposed: number;
            /** @description The class the numbers are about: students on the roster who have signed in, or everyone who attended when there is no roster */
            students: number;
        };
        Coaching: {
            coaching: {
                audio: string;
                language: string[];
                promises: string[];
                scores: {
                    clarity: number;
                    engagement: number;
                    pace: number;
                };
                tips: {
                    atSec: number | null;
                    evidence: string;
                    suggestion: string;
                    title: string;
                }[];
                verdict: string;
            } | null;
            error: string;
            /** @enum {string} */
            status: "uploading" | "queued" | "processing" | "done" | "failed";
        };
        CoachingTrend: {
            scores: {
                clarity: number;
                engagement: number;
                pace: number;
            };
            sessionId: string;
            /** Format: date-time */
            startedAt: string;
            title: string;
        }[];
        CommonMistake: {
            count: number;
            description: string;
            title: string;
        };
        ConceptList: {
            concepts: {
                explanation: string;
                id: string;
                name: string;
                /** @enum {string} */
                status: "proposed" | "accepted";
            }[];
            items: {
                conceptIds: string[];
                key: string;
                /** @enum {string} */
                kind: "poll" | "practice" | "homework";
                /**
                 * @description Who chose the concepts; null until it is tagged
                 * @enum {string|null}
                 */
                source: "ai" | "lecturer" | null;
                text: string;
                /** @description The lesson's or the homework's title */
                where: string;
            }[];
        };
        Confusion: {
            lost: number;
            present: number;
            ratio: number;
            windowSec: number;
        };
        CopilotAnswer: {
            /**
             * @description `uncovered`: the material does not answer it, and `text` is empty. `guided`: it asks for the solution of open homework
             * @enum {string}
             */
            outcome: "answered" | "uncovered" | "guided";
            sources: {
                fileTitle?: string;
                /** @enum {string} */
                kind: "transcript" | "summary" | "file" | "practice" | "poll";
                lessonTitle: string;
                materialId?: string;
                page?: number;
                sessionId: string;
                startSec?: number;
            }[];
            text: string;
        };
        Course: {
            code: string;
            id: string;
            name: string;
        };
        DailyPractice: {
            /** @description Questions answered today */
            done: number;
            /** @description When there is nothing left today: the day (YYYY-MM-DD) the next question comes back; null when nothing is scheduled */
            nextDay: string | null;
            questions: {
                key: string;
                options: string[];
                question: string;
            }[];
        };
        DepartmentReport: {
            courses: {
                code: string;
                id: string;
                lecturer: string;
                name: string;
                /** @description Null for a class of fewer than 5 students */
                numbers: {
                    /** @description Average share of the class present in a lesson */
                    attendance: number | null;
                    /** @description Share of the due homework that was handed in */
                    homework: number | null;
                    lessons: number;
                    /** @description Share of those present who answered a poll, in the lessons that had one */
                    participation: number | null;
                    students: number;
                } | null;
            }[];
            department: string;
        };
        Done: {
            ok: boolean;
        };
        Enrollment: {
            email: string;
            id: string;
            name: string;
            studentNumber: string;
        };
        /**
         * @example {
         *       "code": "SESSION_ENDED",
         *       "message": "השיעור כבר הסתיים"
         *     }
         */
        Error: {
            code: string;
            message: string;
        };
        ExportLink: {
            url: string;
        };
        FeatureConfig: {
            exportFormats: ("xlsx" | "csv" | "sheets")[];
            /** @description The public key for practice reminders; null when the server sends none */
            pushKey: string | null;
        };
        FeedbackStatus: {
            /** Format: date-time */
            closesAt: string | null;
            open: boolean;
            submitted: boolean;
        };
        FeedbackSummary: {
            comments: {
                /** @enum {string} */
                rating: "clear" | "too_fast" | "too_slow" | "unclear";
                text: string;
            }[];
            counts: {
                clear: number;
                too_fast: number;
                too_slow: number;
                unclear: number;
            } | null;
            responses: number;
            visible: boolean;
        };
        Headcount: {
            aiBusy: boolean;
            /** @enum {string|null} */
            countedBy: "ai" | "faces" | null;
            detectionFailed: boolean;
            headcount: {
                boxes: components["schemas"]["Box"][];
                checkinsAtSnap: number;
                confidence: number;
                id: string;
                peopleCount: number | null;
            };
            mismatch: boolean;
            presentCount: number;
        };
        HomeworkReport: {
            marks: {
                answered: boolean;
                direction: string;
                id: string;
                meets: string;
                missing: string;
                score: number;
            }[];
            mistakes: string[];
            questions: {
                id: string;
                score: number;
            }[];
        } | null;
        Insights: {
            /** Format: date-time */
            builtAt: string;
            commonMistakes: components["schemas"]["CommonMistake"][];
            similarPairs: {
                a: {
                    studentName: string;
                    studentNumber: string;
                    submissionId: string;
                };
                b: {
                    studentName: string;
                    studentNumber: string;
                    submissionId: string;
                };
                similarity: number;
            }[];
            submissionCount: number;
        } | null;
        LectureSummary: {
            chapters: {
                startSec: number;
                summary: string;
                title: string;
            }[];
            concepts: {
                explanation: string;
                term: string;
            }[];
            questions: {
                answer: string;
                question: string;
            }[];
            tldr: string;
        } | null;
        LostOutcome: {
            accepted: boolean;
            retryInSec: number;
        };
        Material: {
            /** Format: date-time */
            addedAt: string;
            filename: string;
            id: string;
            /** @enum {string} */
            kind: "file" | "link";
            sessionId: string;
            title: string;
            url: string;
        };
        Me: {
            admin: boolean;
            /** @description The department the caller heads, or empty */
            department: string;
        };
        OwnConcepts: {
            explanation: string;
            id: string;
            /** @description 0–1; null until there are enough answers */
            level: number | null;
            name: string;
        }[];
        Poll: {
            /** Format: date-time */
            closesAt: string | null;
            correctIndex: number | null;
            id: string;
            options: string[];
            question: string;
            results: components["schemas"]["PollResults"];
            sessionId: string;
            /** @enum {string} */
            source: "manual" | "ai";
            /** @enum {string} */
            status: "draft" | "open" | "closed";
        };
        PollDrafts: {
            drafts: {
                correctIndex: number | null;
                options: string[];
                question: string;
            }[];
        };
        PollResults: {
            correctIndex: number | null;
            counts: number[];
            total: number;
        } | null;
        Post: {
            anonymous: boolean;
            answer: string;
            answered: boolean;
            courseId: string;
            displayName: string | null;
            id: string;
            /** Format: date-time */
            postedAt: string;
            sessionId: string | null;
            text: string;
            votes: number;
        };
        PracticeDrafts: {
            drafts: string[];
        };
        PracticeQuestion: {
            id: string;
            question: string;
            sessionId: string;
            /** @enum {string} */
            source: "manual" | "ai";
        };
        PracticeResult: {
            /** @description The option that counts: the first one sent for this question today */
            chosenIndex: number;
            correct: boolean;
            correctIndex: number;
            /** @description Empty for a poll of a past lesson */
            explanation: string;
        };
        QrTicket: {
            refreshInMs: number;
            token: string;
        };
        QuizDrafts: {
            drafts: {
                correctIndex: number;
                explanation: string;
                options: string[];
                question: string;
            }[];
        };
        QuizQuestion: {
            correctIndex: number;
            explanation: string;
            id: string;
            options: string[];
            question: string;
        };
        QuizQuestions: components["schemas"]["QuizQuestion"][];
        Received: {
            received: number;
        };
        Recording: {
            error: string;
            filename: string;
            id: string;
            /** @enum {string} */
            kind: "media" | "transcript";
            offsetSec: number;
            published: boolean;
            sessionId: string;
            sizeBytes: number;
            /** @enum {string} */
            status: "uploading" | "queued" | "processing" | "done" | "failed";
            summary: components["schemas"]["LectureSummary"];
        };
        RosterImport: {
            added: number;
            skipped: {
                line: number;
                /** @enum {string} */
                reason: "NO_EMAIL_OR_ID" | "BAD_EMAIL" | "DUPLICATE" | "ASSISTANT";
                text: string;
            }[];
            updated: number;
        };
        RosterLink: {
            courses: number;
            studentNumber: string;
        };
        Rubric: {
            guide: {
                instructions: string;
                questions: {
                    id: string;
                    sections: {
                        asked: string;
                        expected: string;
                        givingAway: string;
                        id: string;
                        requirements: string[];
                    }[];
                    title: string;
                }[];
            } | null;
            locked: boolean;
            notes: string;
        };
        RubricOutline: {
            questions: {
                id: string;
                sections: {
                    asked: string;
                    id: string;
                    requirements: string[];
                }[];
                title: string;
            }[];
        } | null;
        Session: {
            courseId: string;
            /** Format: date-time */
            endedAt: string | null;
            id: string;
            questionsPaused: boolean;
            /** Format: date-time */
            startedAt: string;
            /** @enum {string} */
            status: "active" | "ended";
            title: string;
        };
        Slot: {
            ends: string;
            id: string;
            room: string;
            starts: string;
            weekday: number;
        };
        StaffMember: {
            email: string;
            id: string;
            name: string;
        };
        StartedRecording: components["schemas"]["Recording"] & {
            chunkBytes: number;
        };
        Submission: {
            assignmentId: string;
            checkCount: number;
            error: string;
            files: string[];
            finalError?: string;
            finalReport?: components["schemas"]["HomeworkReport"];
            /**
             * @description The AI grade of the hand-in (the four final fields) is sent to the lecturer only
             * @enum {string|null}
             */
            finalStatus?: "processing" | "done" | "failed" | null;
            finalTotal?: number | null;
            /** Format: date-time */
            handedInAt: string | null;
            id: string;
            late: boolean;
            report: components["schemas"]["HomeworkReport"];
            /** Format: date-time */
            reviewedAt: string | null;
            /** @enum {string} */
            status: "processing" | "done" | "failed";
            studentName: string;
            studentNumber: string;
            /** Format: date-time */
            submittedAt: string;
            total: number | null;
        };
        SubmissionView: {
            checksLeft: number;
            commonMistakes: components["schemas"]["CommonMistake"][];
            outline: components["schemas"]["RubricOutline"];
            submission: components["schemas"]["Submission"];
        };
        Themes: {
            themes: {
                postIds: string[];
                summary: string;
                title: string;
            }[];
        };
        Timeline: {
            buckets: {
                count: number;
                t: number;
            }[];
            bucketSec: number;
            spikes: {
                chapter: string | null;
                count: number;
                t: number;
            }[];
        };
        User: {
            /** @description The department this user heads, or empty */
            department: string;
            email: string;
            id: string;
            name: string;
            /** @enum {string} */
            role: "student" | "lecturer";
            studentNumber: string;
        };
        Verdicts: {
            verdicts: {
                [key: string]: "pending" | "ok" | "empty_seat" | "collision" | "no_response";
            };
        };
        WeeklyTopics: {
            questions: number;
            topics: {
                questions: number;
                summary: string;
                title: string;
            }[];
        };
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export type operations = Record<string, never>;
