// PocketBase sends the OAuth popup to /_/#/auth/oauth2-redirect-{success,failure}; nginx serves this page instead of its admin UI.
if (location.hash.includes('failure')) document.getElementById('msg').textContent = 'ההתחברות נכשלה — סגרו את החלון ונסו שוב.';
else setTimeout(() => window.close(), 300);
