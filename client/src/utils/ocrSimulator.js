/**
 * WorkBridge Simulated Neural OCR Engine
 * Emulates local PyTorch / Tesseract / EasyOCR inference pipeline for Indian Govt IDs:
 * - Aadhaar (UIDAI 12-digit)
 * - Election Commission Voter ID (EPIC)
 * - Income Tax PAN Card (10-character alphanumeric)
 */

export const MOCK_OCR_PROFILES = {
  aadhaar: {
    document_type: 'Aadhaar Card (UIDAI)',
    full_name: 'RAMESH DNYANESHWAR PATIL',
    id_number: '8942 1083 4921',
    dob: '14/05/1992',
    gender: 'MALE',
    father_name: 'Dnyaneshwar Patil',
    address: 'Room 12, Chawl No. 4, LBS Marg, Kurla West, Mumbai, Maharashtra 400070',
    pincode: '400070',
    issue_year: '2016',
    bounding_boxes: [
      { field: 'GOVT_EMBLEM', x: 28, y: 18, width: 44, height: 50, confidence: 0.998 },
      { field: 'FULL_NAME', x: 120, y: 48, width: 220, height: 26, confidence: 0.985 },
      { field: 'DOB_GENDER', x: 120, y: 82, width: 170, height: 22, confidence: 0.992 },
      { field: 'AADHAAR_UID', x: 95, y: 155, width: 260, height: 34, confidence: 0.989 },
      { field: 'SECURE_QR', x: 310, y: 45, width: 85, height: 85, confidence: 0.994 }
    ],
    security_analysis: {
      hologram_detected: true,
      microprint_valid: true,
      qr_checksum: 'VALID_SHA256_UIDAI_KEY_2026',
      tamper_probability: 0.012,
      overall_confidence_percentage: 98.4,
      verdict: 'APPROVED_GENUINE'
    }
  },
  voter_id: {
    document_type: 'Voter ID (Election Commission of India)',
    full_name: 'SUNITA RADHESHYAM SHARMA',
    id_number: 'MH/04/082/98214',
    dob: '20/11/1995',
    gender: 'FEMALE',
    father_name: 'Radheshyam Sharma',
    address: 'Flat 302, Sai Kripa Society, Santacruz East, Mumbai, Maharashtra 400055',
    pincode: '400055',
    issue_year: '2018',
    bounding_boxes: [
      { field: 'ECI_SEAL', x: 30, y: 20, width: 48, height: 48, confidence: 0.995 },
      { field: 'EPIC_NUMBER', x: 130, y: 35, width: 180, height: 26, confidence: 0.988 },
      { field: 'ELECTOR_NAME', x: 130, y: 70, width: 240, height: 28, confidence: 0.978 },
      { field: 'PHOTO_AVATAR', x: 30, y: 80, width: 80, height: 100, confidence: 0.999 }
    ],
    security_analysis: {
      hologram_detected: true,
      microprint_valid: true,
      qr_checksum: 'VALID_ECI_SECURITY_HASH',
      tamper_probability: 0.024,
      overall_confidence_percentage: 96.2,
      verdict: 'APPROVED_GENUINE'
    }
  },
  pan_card: {
    document_type: 'Income Tax PAN Card (Govt of India)',
    full_name: 'AMIT PRAKASH SHINDE',
    id_number: 'BKWPS8192K',
    dob: '08/02/1998',
    gender: 'MALE',
    father_name: 'Prakash Shinde',
    address: 'Bandra Reclamation Colony, Bandra West, Mumbai, Maharashtra 400050',
    pincode: '400050',
    issue_year: '2020',
    bounding_boxes: [
      { field: 'INCOME_TAX_LOGO', x: 25, y: 15, width: 50, height: 45, confidence: 0.994 },
      { field: 'PAN_NUMBER', x: 120, y: 55, width: 170, height: 30, confidence: 0.986 },
      { field: 'HOLDER_NAME', x: 120, y: 95, width: 230, height: 26, confidence: 0.974 }
    ],
    security_analysis: {
      hologram_detected: true,
      microprint_valid: true,
      qr_checksum: 'VALID_NSDL_TAX_HASH',
      tamper_probability: 0.038,
      overall_confidence_percentage: 94.8,
      verdict: 'APPROVED_GENUINE'
    }
  }
};

/**
 * Simulate OCR scanning latency with realistic progress steps
 */
export async function runSimulatedOCR(docType = 'aadhaar', customName = null) {
  // Simulate network / neural inference delay
  await new Promise((resolve) => setTimeout(resolve, 800));

  const profile = MOCK_OCR_PROFILES[docType] || MOCK_OCR_PROFILES.aadhaar;
  const result = JSON.parse(JSON.stringify(profile));

  if (customName && customName.trim().length > 0) {
    result.full_name = customName.toUpperCase();
    if (result.bounding_boxes.find((b) => b.field === 'FULL_NAME')) {
      result.bounding_boxes.find((b) => b.field === 'FULL_NAME').label = customName.toUpperCase();
    }
  }

  return {
    success: true,
    engine: 'WorkBridge DeepOCR v3.4 (PyTorch / CRAFT Text Detector)',
    timestamp: new Date().toISOString(),
    extracted_fields: {
      document_type: result.document_type,
      id_number: result.id_number,
      full_name: result.full_name,
      dob: result.dob,
      gender: result.gender,
      father_name: result.father_name,
      address: result.address,
      pincode: result.pincode
    },
    bounding_boxes: result.bounding_boxes,
    security_analysis: result.security_analysis
  };
}

