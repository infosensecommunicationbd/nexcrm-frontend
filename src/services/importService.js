import api from './api';
import { downloadFileWithAuth } from '../utils/downloadFile';

const importService = {
  // Streams the clean (headers-only) CSV starter template for a target.
  downloadTemplate: (target) =>
    downloadFileWithAuth(`/imports/templates/${target}`, `${target}_template.csv`),

  // Streams a demo CSV: headers + illustrative example rows showing what to enter.
  downloadDemo: (target) =>
    downloadFileWithAuth(`/imports/templates/${target}?demo=1`, `${target}_demo.csv`),

  // `data` is a FormData (file upload) or a plain object (Google Sheet). The
  // preview endpoint maps + validates without persisting.
  preview: (data) => api.post('/imports/preview', data),

  importUpload:      (formData) => api.post('/imports/upload', formData),
  importGoogleSheet: (payload)  => api.post('/imports/google-sheet', payload),
};

export default importService;
