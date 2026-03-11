const axios = require('axios');
const fs = require('fs');

const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjM1LCJyb2xlIjoiTUVERUNJTiIsInVzZXJJZCI6MjcsImlhdCI6MTc1MjE2OTQyMiwiZXhwIjoxNzUyMTczMDIyfQ.tj_eclBhL4qy-xitWPABfWgsq9kpqPY9ptNUFp2zAyg';

async function exportConsultation() {
  try {
    const response = await axios.get('http://localhost:3000/api/consultations/46/pdf', {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/pdf'
      },
      responseType: 'arraybuffer'
    });
    
    fs.writeFileSync('consultation_46.pdf', response.data);
    console.log('PDF exporté avec succès : consultation_46.pdf');
  } catch (error) {
    console.error('Erreur:', error.response ? error.response.data : error.message);
  }
}

exportConsultation(); 