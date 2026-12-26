// Runs inside EAS builds, before dependencies are installed (the
// "eas-build-pre-install" script in package.json). EAS builds from a copy of
// the project, so this never changes the package.json in the repository.
//
// Every profile except "development" leaves the dev client out of the native
// build. Its launcher brings in Google ML Kit (a barcode scanner), which sends
// device information to Google; the privacy policy says the app does not.
const fs = require('fs');

const DEV_CLIENT = ['expo-dev-client', 'expo-dev-launcher', 'expo-dev-menu'];

if (process.env.EAS_BUILD_PROFILE && process.env.EAS_BUILD_PROFILE !== 'development') {
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  pkg.expo = { ...pkg.expo, autolinking: { ...pkg.expo?.autolinking, exclude: DEV_CLIENT } };
  fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n');
  console.log(`Left out of this build: ${DEV_CLIENT.join(', ')}`);
}
