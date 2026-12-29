import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import readline from 'readline';

const HTPASSWD_PATH = path.resolve(process.cwd(), 'nginx/.htpasswd');

function hashPassword(password) {
  // Nginx supports {SHA} format for basic auth
  const hash = crypto.createHash('sha1').update(password).digest('base64');
  return `{SHA}${hash}`;
}

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

console.log('🔒 CRM Dashboard - Nginx Auth Credentials Generator');
console.log('-----------------------------------------------------------');

rl.question('Enter Username (default: admin): ', (usernameInput) => {
  const username = usernameInput.trim() || 'admin';
  
  rl.question('Enter Password (8 characters or more): ', (passwordInput) => {
    const password = passwordInput.trim();
    if (password.length < 8 || username.includes(':')) {
      console.error('\nNothing saved. Use a password of 8 characters or more, and no ":" in the username.');
      rl.close();
      process.exitCode = 1;
      return;
    }

    let currentContent = '';
    if (fs.existsSync(HTPASSWD_PATH)) {
      currentContent = fs.readFileSync(HTPASSWD_PATH, 'utf8');
    }

    // Replace existing line for username or append
    const lines = currentContent.split('\n').filter(line => line.trim().length > 0 && !line.startsWith(`${username}:`));
    lines.push(`${username}:${hashPassword(password)}`);

    fs.writeFileSync(HTPASSWD_PATH, lines.join('\n') + '\n', { mode: 0o600 });

    console.log('\n✅ Credentials saved to nginx/.htpasswd');
    console.log(`👤 Username: ${username}`);
    console.log('\nYou can run this script again to add or update more users!');
    rl.close();
  });
});
