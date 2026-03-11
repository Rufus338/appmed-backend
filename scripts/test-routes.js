const axios = require('axios');
const fs = require('fs');

const rawData = fs.readFileSync(require.resolve('../routes.json'), 'utf8');
// Clean up BOM and other non-JSON characters from the start of the file
const cleanedData = rawData.trim().replace(/^[\uFEFF\u0000]/, '');
const routes = JSON.parse(cleanedData);

const API_BASE_URL = 'http://localhost:3000/api';

const userCredentials = {
  email: "dr.mutombo@hopital.com",
  password: "MotDePasse123!",
};

const staffCredentials = {
  email: "j.martin@hopital-central.com",
  password: "MedecinPass2023!",
};

const patientId = 28;

// Cette liste sera remplie à partir des logs du serveur
const routesToTest = routes;

async function getAuthToken(credentials, loginPath) {
    try {
        const response = await axios.post(`${API_BASE_URL}${loginPath}`, credentials);
        return response.data.access_token;
    } catch (error) {
        console.error(`Failed to get token for ${credentials.email}:`, error.response ? error.response.data : error.message);
        return null;
    }
}

async function testRoute(route, token) {
    const { method, path } = route;
    let url = `${API_BASE_URL}${path.replace('/api', '')}`;

    // Replace parameters in URL
    url = url.replace(/:id/g, patientId)
             .replace(/:patientId/g, patientId)
             .replace(/:departmentId/g, 1) // Using a default department ID
             .replace(/:parametre/g, 'temperature') // Using a default parameter
             .replace(/:date/g, new Date().toISOString().split('T')[0]) // Using today's date
             .replace(/:ordonnanceId/g, 1); // Using a default ordonnance ID


    const config = {
        method: method.toLowerCase(),
        url,
        headers: token ? { 'Authorization': `Bearer ${token}` } : {},
        data: {} // Sending empty body for now
    };

    console.log(`Testing ${method} ${url}`);

    try {
        const response = await axios(config);
        console.log(`  SUCCESS: ${response.status} ${response.statusText}`);
    } catch (error) {
        console.error(`  ERROR: ${method} ${url} failed:`, error.response ? `${error.response.status} ${error.response.statusText}` : error.message);
    }
}


async function main() {
    console.log('Starting API tests...');

    const userToken = await getAuthToken(userCredentials, '/auth/login');
    const staffToken = await getAuthToken(staffCredentials, '/staff/login');

    if (!userToken) {
        console.error("Could not get user token. Stopping tests.");
    }
    if (!staffToken) {
        console.error("Could not get staff token. Some tests might fail.");
    }

    // Ici, nous allons devoir décider quel token utiliser pour quelle route.
    // Pour l'instant, on va essayer avec le token utilisateur.
    for (const route of routesToTest) {
        // Simple logique pour choisir le token
        let token = null; // No token for public routes by default
        if (route.path.includes('/staff')) {
            token = staffToken;
        } else if (
            route.path.includes('/users') ||
            route.path.includes('/patients') ||
            route.path.includes('/ordonnances') ||
            route.path.includes('/nurse-') ||
            route.path.includes('/dossiers-medicaux') ||
            route.path.includes('/consultations') ||
            route.path.includes('/examens') ||
            route.path.includes('/acte-chirurgical') ||
            route.path.includes('/protected')
        ) {
            token = userToken;
        }

        // Handle login routes specifically
        if (route.path.includes('login')) continue;


        await testRoute(route, token);
    }

    console.log('API tests finished.');
}

main(); 