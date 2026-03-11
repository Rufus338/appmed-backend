import { createTheme } from '@mui/material/styles';

const theme = createTheme({
  palette: {
    primary: {
      main: '#1976d2', // Bleu
    },
    secondary: {
      main: '#757575', // Gris
    },
    error: {
      main: '#d32f2f', // Rouge
    },
    success: {
      main: '#2e7d32', // Vert
    },
  },
});

export default theme; 