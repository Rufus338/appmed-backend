const axios = require('axios');

const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjM1LCJyb2xlIjoiTUVERUNJTiIsInVzZXJJZCI6MjcsImlhdCI6MTc1MjE2OTQyMiwiZXhwIjoxNzUyMTczMDIyfQ.tj_eclBhL4qy-xitWPABfWgsq9kpqPY9ptNUFp2zAyg';

async function interpretExam() {
  try {
    const examId = 9; // ID de l'examen que nous venons de créer
    console.log(`Demande d'interprétation IA pour l'examen ${examId}:`);
    
    const interpretationResponse = await axios.post(
      `http://localhost:3000/api/ia/interpretation-examen/${examId}`,
      {},
      {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      }
    );
    
    console.log('Interprétation IA:', JSON.stringify(interpretationResponse.data, null, 2));
  } catch (error) {
    console.error('Erreur:', error.response ? error.response.data : error.message);
    if (error.response && error.response.data) {
      console.log('Détails de l\'erreur:', JSON.stringify(error.response.data, null, 2));
    }
  }
}

interpretExam(); 