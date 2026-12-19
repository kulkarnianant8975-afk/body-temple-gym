// Prints an ADMIN_EXTRA_USERS entry for one more admin login:
//   node scripts/hash-password.mjs name@example.com 'their password'
// Add it to .env (comma-separated for several), then restart the bot.
import { hashPassword } from '../src/admin/auth.js';

const [user, password] = process.argv.slice(2);
if (!user || !password) {
  console.error('Usage: node scripts/hash-password.mjs <username or email> <password>');
  process.exit(1);
}
console.log(hashPassword(user, password));
