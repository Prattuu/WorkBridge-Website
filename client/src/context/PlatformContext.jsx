import React, { createContext, useContext, useState, useEffect } from 'react';
import { CURATED_GIGS, NEGOTIATION_TAGS, SKILL_TIERS } from '../mockData/curatedJobs';
import { INITIAL_DATABASE, ADMIN_STAFF_MEMBERS } from '../mockData/initialDatabase';
import { runSimulatedOCR } from '../utils/ocrSimulator';
import { parseCandidatePitch } from '../utils/videoNLPParser';

const PlatformContext = createContext();

const STORAGE_KEY = 'wb_ecosystem_db_v1';

export const PlatformProvider = ({ children }) => {
  // Load or initialize state from LocalStorage
  const [db, setDb] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.warn('Could not parse saved DB, resetting to defaults.', e);
    }
    return {
      ...INITIAL_DATABASE,
      gigs: CURATED_GIGS
    };
  });

  // Save to LocalStorage whenever DB changes
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (e) {
      console.warn('LocalStorage save failed', e);
    }
  }, [db]);

  // Role: 'worker' | 'employer' | 'admin'
  const [role, setRole] = useState(() => {
    return localStorage.getItem('wb_active_role') || 'worker';
  });

  // Active Admin Staff member
  const [activeAdminStaff, setActiveAdminStaff] = useState(ADMIN_STAFF_MEMBERS[0]);

  // Current logged in user profile (Worker or Employer)
  const [activeWorkerProfile, setActiveWorkerProfile] = useState(() => {
    return db.worker_profiles[0] || INITIAL_DATABASE.worker_profiles[0];
  });

  const [activeEmployerProfile, setActiveEmployerProfile] = useState(() => {
    return db.employer_profiles[0] || INITIAL_DATABASE.employer_profiles[0];
  });

  // Active Live Shift & Escrow Token State
  const activeShift = db.shifts.find((s) => s.status === 'active') || null;
  const activeEscrowToken = db.escrow_tokens.find((t) => t.status === 'Held') ||
    db.escrow_tokens.find((t) => t.status === 'Created') || db.escrow_tokens[0];

  // Redis-style shift timer ticking every 1s
  const [timerSeconds, setTimerSeconds] = useState(() => {
    if (activeShift?.punch_in_time) {
      const elapsed = Math.floor((Date.now() - new Date(activeShift.punch_in_time).getTime()) / 1000);
      return Math.max(0, elapsed);
    }
    return 38 * 60; // 38 mins default demo
  });

  useEffect(() => {
    let interval = null;
    if (activeShift && activeShift.status === 'active') {
      interval = setInterval(() => {
        setTimerSeconds((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [activeShift]);

  // Format timer
  const formatTimer = (seconds) => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const accruedPayout = activeShift
    ? parseFloat(((timerSeconds / 3600) * activeShift.hourly_rate).toFixed(2))
    : 0;

  // Role switching
  const switchRole = (newRole) => {
    setRole(newRole);
    localStorage.setItem('wb_active_role', newRole);
  };

  // Staff admin switching
  const switchStaffAdmin = (staffId) => {
    const member = ADMIN_STAFF_MEMBERS.find((m) => m.id === staffId);
    if (member) {
      setActiveAdminStaff(member);
    }
  };

  // --------------------------------------------------------------------------
  // WORKER JOURNEY ACTIONS
  // --------------------------------------------------------------------------

  // Run OCR on document upload
  const performWorkerOCR = async (docType = 'aadhaar', customName = null) => {
    const ocrResult = await runSimulatedOCR(docType, customName || activeWorkerProfile.full_name);

    setDb((prev) => {
      const updatedProfiles = prev.worker_profiles.map((p) => {
        if (p.id === activeWorkerProfile.id) {
          return {
            ...p,
            document_type: ocrResult.extracted_fields.document_type,
            ocr_data: ocrResult.extracted_fields,
            verification_score: Math.round(ocrResult.security_analysis.overall_confidence_percentage)
          };
        }
        return p;
      });

      return {
        ...prev,
        worker_profiles: updatedProfiles
      };
    });

    return ocrResult;
  };

  // Run Speech-to-Text NLP on candidate 30-60s video pitch
  const performPitchAnalysis = async (transcript, durationSeconds = 34) => {
    const nlpResult = await parseCandidatePitch(
      transcript,
      durationSeconds,
      activeWorkerProfile.full_name
    );

    setDb((prev) => {
      const updatedProfiles = prev.worker_profiles.map((p) => {
        if (p.id === activeWorkerProfile.id) {
          return {
            ...p,
            video_pitch: {
              duration_seconds: durationSeconds,
              audio_transcript: transcript,
              extracted_skills: nlpResult.nlp_metrics.extracted_skills,
              reliability_score: nlpResult.nlp_metrics.reliability_score,
              sentiment: nlpResult.nlp_metrics.sentiment,
              punctuality_intent: nlpResult.nlp_metrics.punctuality_intent
            },
            skills: Array.from(new Set([...p.skills, ...nlpResult.nlp_metrics.extracted_skills]))
          };
        }
        return p;
      });

      return {
        ...prev,
        worker_profiles: updatedProfiles
      };
    });

    return nlpResult;
  };

  // Update Worker Digital Card manually (editing skills or bio)
  const updateWorkerCard = (updatedSkills, updatedBio) => {
    setDb((prev) => {
      const updatedProfiles = prev.worker_profiles.map((p) => {
        if (p.id === activeWorkerProfile.id) {
          return {
            ...p,
            skills: updatedSkills,
            bio: updatedBio
          };
        }
        return p;
      });
      return { ...prev, worker_profiles: updatedProfiles };
    });
  };

  // --------------------------------------------------------------------------
  // ESCROW & SHIFT STATE MACHINE
  // --------------------------------------------------------------------------

  // Scan 1: Punch-In (transitions Escrow to 'Held', locks wage, starts shift timer)
  const punchInShift = (gigId, customWorkerId = null) => {
    const targetGig = db.gigs.find((g) => g.id === gigId) || db.gigs[0];
    const workerId = customWorkerId || activeWorkerProfile.id;
    const nowIso = new Date().toISOString();

    const newShiftId = `shf_${Date.now().toString().slice(-4)}`;
    const newShift = {
      id: newShiftId,
      gig_id: targetGig.id,
      gig_title: targetGig.title,
      worker_id: workerId,
      worker_name: activeWorkerProfile.full_name,
      employer_id: activeEmployerProfile.id,
      employer_name: targetGig.employer_name,
      escrow_token_id: `tok_esc_${Date.now().toString().slice(-4)}`,
      status: 'active',
      punch_in_time: nowIso,
      punch_out_time: null,
      punch_in_lat: targetGig.geo_lat,
      punch_in_lng: targetGig.geo_lng,
      punch_out_lat: null,
      punch_out_lng: null,
      geo_distance_meters: 18.5,
      hourly_rate: targetGig.hourly_rate,
      total_duration_minutes: 0,
      accrued_payout: 0,
      max_escrow_wage: targetGig.total_amount
    };

    const newEscrowToken = {
      id: newShift.escrow_token_id,
      gig_id: targetGig.id,
      shift_id: newShiftId,
      employer_id: activeEmployerProfile.id,
      worker_id: workerId,
      amount: targetGig.total_amount,
      platform_fee: parseFloat((targetGig.total_amount * 0.125).toFixed(2)),
      worker_payout_target: parseFloat((targetGig.total_amount * 0.875).toFixed(2)),
      status: 'Held', // HELD: Shift is active!
      token_hash: '0x' + Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2),
      tx_hash: '0x' + Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2),
      locked_at: nowIso,
      released_at: null,
      payout_rail: 'UPI Instant Disbursal'
    };

    const newAuditEntry = {
      id: `ledg_${Date.now().toString().slice(-4)}`,
      escrow_token_id: newEscrowToken.id,
      event_type: 'SHIFT_PUNCH_IN_HELD',
      previous_state: 'Created',
      new_state: 'Held',
      amount: targetGig.total_amount,
      initiated_by: `${activeWorkerProfile.full_name} (Worker)`,
      signature: `sig_ed25519_${Math.random().toString(16).slice(2, 10)}`,
      note: `Worker scanned Dynamic QR within 5km radius. Escrow funds strictly LOCKED to [Held]. Shift timer started.`,
      timestamp: nowIso
    };

    setDb((prev) => ({
      ...prev,
      shifts: [newShift, ...prev.shifts.filter((s) => s.status !== 'active')],
      escrow_tokens: [newEscrowToken, ...prev.escrow_tokens],
      audit_ledger: [newAuditEntry, ...prev.audit_ledger]
    }));

    setTimerSeconds(0);
    return { success: true, shift: newShift, token: newEscrowToken };
  };

  // Scan 2: Punch-Out (halts shift timer, marks token 'Released', triggers instant UPI settlement)
  const punchOutShift = (shiftId = null) => {
    const targetShift = shiftId
      ? db.shifts.find((s) => s.id === shiftId)
      : db.shifts.find((s) => s.status === 'active') || db.shifts[0];

    if (!targetShift) return { success: false, message: 'No active shift found.' };

    const nowIso = new Date().toISOString();
    const durationMinutes = Math.max(1, Math.round(timerSeconds / 60));
    const finalPayout = Math.min(
      targetShift.max_escrow_wage,
      parseFloat(((durationMinutes / 60) * targetShift.hourly_rate).toFixed(2)) || targetShift.max_escrow_wage
    );

    const relatedToken = db.escrow_tokens.find((t) => t.id === targetShift.escrow_token_id);
    const tokenTxHash = '0x' + Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2);

    const newAuditEntry = {
      id: `ledg_${Date.now().toString().slice(-4)}`,
      escrow_token_id: targetShift.escrow_token_id,
      event_type: 'SHIFT_PUNCH_OUT_RELEASED',
      previous_state: 'Held',
      new_state: 'Released',
      amount: finalPayout,
      initiated_by: `${targetShift.worker_name} (Worker Punch-Out)`,
      signature: `sig_ed25519_${Math.random().toString(16).slice(2, 10)}`,
      note: `Punch-Out verified via Dynamic QR. Metro Escrow Token transitioned to [Released]. Instant UPI rail transfer executed to ${activeWorkerProfile.ocr_data?.full_name || 'Worker'}.`,
      timestamp: nowIso
    };

    setDb((prev) => {
      const updatedShifts = prev.shifts.map((s) => {
        if (s.id === targetShift.id) {
          return {
            ...s,
            status: 'completed',
            punch_out_time: nowIso,
            total_duration_minutes: durationMinutes,
            accrued_payout: finalPayout
          };
        }
        return s;
      });

      const updatedTokens = prev.escrow_tokens.map((t) => {
        if (t.id === targetShift.escrow_token_id) {
          return {
            ...t,
            status: 'Released',
            released_at: nowIso,
            tx_hash: tokenTxHash
          };
        }
        return t;
      });

      return {
        ...prev,
        shifts: updatedShifts,
        escrow_tokens: updatedTokens,
        audit_ledger: [newAuditEntry, ...prev.audit_ledger]
      };
    });

    return {
      success: true,
      payoutAmount: finalPayout,
      txHash: tokenTxHash,
      durationMinutes
    };
  };

  // Reset demo escrow & shift state
  const resetDemoShift = () => {
    setDb((prev) => ({
      ...prev,
      shifts: INITIAL_DATABASE.shifts,
      escrow_tokens: INITIAL_DATABASE.escrow_tokens,
      audit_ledger: INITIAL_DATABASE.audit_ledger
    }));
    setTimerSeconds(38 * 60);
  };

  // --------------------------------------------------------------------------
  // EMPLOYER JOURNEY ACTIONS
  // --------------------------------------------------------------------------

  // Post a new Gig with Negotiation & Multi-day calculation
  const publishGig = (gigData) => {
    const totalWage = parseFloat((Number(gigData.hourly_rate) * Number(gigData.estimated_hours) * Number(gigData.days || 1)).toFixed(2));
    const platformFee = parseFloat((totalWage * 0.125).toFixed(2));

    const newGig = {
      id: `gig_custom_${Date.now().toString().slice(-4)}`,
      tier: gigData.tier || SKILL_TIERS.SEMI_SKILLED,
      title: gigData.title,
      title_hi: gigData.title,
      title_mr: gigData.title,
      description: gigData.description || 'Hyperlocal shift with guaranteed single-token dynamic escrow.',
      employer_name: activeEmployerProfile.company_name,
      premise_type: gigData.premise_type || activeEmployerProfile.premise_tag,
      hourly_rate: Number(gigData.hourly_rate),
      estimated_hours: Number(gigData.estimated_hours),
      multi_day_options: [1, 2, 5],
      total_amount: totalWage,
      location_name: gigData.location_name || 'Kurla Commercial Estate',
      distance_km: 1.2,
      geo_lat: gigData.geo_lat || activeEmployerProfile.geo_lat,
      geo_lng: gigData.geo_lng || activeEmployerProfile.geo_lng,
      required_skills: gigData.skills || ['Punctual & Reliable', 'Shift Ready'],
      status: 'open',
      negotiation_tiers: NEGOTIATION_TAGS,
      audio_summary: `${gigData.title} in Kurla for ${gigData.estimated_hours} hours at ${gigData.hourly_rate} rupees per hour.`
    };

    // Escrow token in 'Created' state (dynamic QR is STRICTLY LOCKED until employer funds it)
    const newEscrowToken = {
      id: `tok_esc_${Date.now().toString().slice(-4)}`,
      gig_id: newGig.id,
      shift_id: null,
      employer_id: activeEmployerProfile.id,
      worker_id: null,
      amount: totalWage,
      platform_fee: platformFee,
      worker_payout_target: totalWage - platformFee,
      status: 'Created', // STRICT: Dynamic QR code remains LOCKED until status transitions to 'Held'
      token_hash: '0x' + Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2),
      tx_hash: '0x' + Math.random().toString(16).slice(2),
      locked_at: null,
      released_at: null,
      payout_rail: 'UPI Instant Disbursal'
    };

    const newAuditEntry = {
      id: `ledg_${Date.now().toString().slice(-4)}`,
      escrow_token_id: newEscrowToken.id,
      event_type: 'GIG_PUBLISHED_ESCROW_CREATED',
      previous_state: null,
      new_state: 'Created',
      amount: totalWage,
      initiated_by: `${activeEmployerProfile.company_name} (Employer)`,
      signature: `sig_ed25519_${Math.random().toString(16).slice(2, 10)}`,
      note: `Gig published. Dynamic QR is STRICTLY LOCKED in [Created] state until fund deposit confirmation.`,
      timestamp: new Date().toISOString()
    };

    setDb((prev) => ({
      ...prev,
      gigs: [newGig, ...prev.gigs],
      escrow_tokens: [newEscrowToken, ...prev.escrow_tokens],
      audit_ledger: [newAuditEntry, ...prev.audit_ledger]
    }));

    return { newGig, newEscrowToken };
  };

  // Fund & Lock Escrow (transitions token from 'Created' to 'Held', unlocking the Dynamic QR Code)
  const fundAndUnlockEscrowQR = (tokenId) => {
    const nowIso = new Date().toISOString();
    setDb((prev) => {
      const updatedTokens = prev.escrow_tokens.map((t) => {
        if (t.id === tokenId) {
          return {
            ...t,
            status: 'Held',
            locked_at: nowIso
          };
        }
        return t;
      });

      const auditEntry = {
        id: `ledg_${Date.now().toString().slice(-4)}`,
        escrow_token_id: tokenId,
        event_type: 'ESCROW_FUNDS_DEPOSITED_QR_UNLOCKED',
        previous_state: 'Created',
        new_state: 'Held',
        amount: 960.00,
        initiated_by: `${activeEmployerProfile.company_name} (Employer Fund Escrow)`,
        signature: `sig_ed25519_${Math.random().toString(16).slice(2, 10)}`,
        note: `Employer confirmed escrow fund deposit. Dynamic QR code unlocked for worker punch-in.`,
        timestamp: nowIso
      };

      return {
        ...prev,
        escrow_tokens: updatedTokens,
        audit_ledger: [auditEntry, ...prev.audit_ledger]
      };
    });
  };

  // Update Employer Premise Info
  const updateEmployerPremise = (premiseType, address, lat, lng) => {
    setDb((prev) => {
      const updatedProfiles = prev.employer_profiles.map((p) => {
        if (p.id === activeEmployerProfile.id) {
          return {
            ...p,
            premise_tag: premiseType,
            address,
            geo_lat: lat,
            geo_lng: lng
          };
        }
        return p;
      });
      return { ...prev, employer_profiles: updatedProfiles };
    });
  };

  // --------------------------------------------------------------------------
  // IN-APP COMMUNICATION & PRIVACY SHIELD
  // --------------------------------------------------------------------------

  // Send message through masked proxy channel
  const sendMaskedMessage = (sessionId, senderRole, text) => {
    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setDb((prev) => {
      const updatedSessions = prev.contact_mask_sessions.map((s) => {
        if (s.id === sessionId) {
          return {
            ...s,
            total_messages: s.total_messages + 1,
            last_activity: 'Just now',
            messages: [...s.messages, { sender: senderRole, text, time: now }]
          };
        }
        return s;
      });
      return { ...prev, contact_mask_sessions: updatedSessions };
    });
  };

  // Flag session for dispute
  const flagDisputeSession = (sessionId, reason) => {
    setDb((prev) => {
      const updatedSessions = prev.contact_mask_sessions.map((s) => {
        if (s.id === sessionId) {
          return {
            ...s,
            is_flagged_for_dispute: true,
            dispute_reason: reason
          };
        }
        return s;
      });
      return { ...prev, contact_mask_sessions: updatedSessions };
    });
  };

  // --------------------------------------------------------------------------
  // OPERATIONS ADMIN CONSOLE ACTIONS
  // --------------------------------------------------------------------------

  // Approve or Reject KYC
  const reviewKYCApplication = (workerProfileId, isApproved, auditNotes) => {
    const staffName = activeAdminStaff.name;
    const nowIso = new Date().toISOString();

    setDb((prev) => {
      const updatedProfiles = prev.worker_profiles.map((p) => {
        if (p.id === workerProfileId) {
          return {
            ...p,
            kyc_status: isApproved ? 'verified' : 'rejected',
            admin_review: {
              reviewed_by: staffName,
              status: isApproved ? 'VERIFIED_APPROVED' : 'REJECTED',
              notes: auditNotes || 'Passed document OCR and video speech integrity check.',
              timestamp: nowIso
            }
          };
        }
        return p;
      });

      const auditEntry = {
        id: `ledg_adm_${Date.now().toString().slice(-4)}`,
        escrow_token_id: 'SYSTEM_KYC',
        event_type: isApproved ? 'KYC_APPLICATION_APPROVED' : 'KYC_APPLICATION_REJECTED',
        previous_state: 'pending',
        new_state: isApproved ? 'verified' : 'rejected',
        amount: 0,
        initiated_by: `${staffName} (${activeAdminStaff.role_title})`,
        signature: `sig_ed25519_staff_${Math.random().toString(16).slice(2, 8)}`,
        note: `KYC document & pitch analysis reviewed. Result: ${isApproved ? 'APPROVED' : 'REJECTED'}. Staff Note: ${auditNotes}`,
        timestamp: nowIso
      };

      return {
        ...prev,
        worker_profiles: updatedProfiles,
        audit_ledger: [auditEntry, ...prev.audit_ledger]
      };
    });
  };

  // Admin Manual Override: Force Release Escrow
  const adminForceReleaseEscrow = (tokenId, reason) => {
    const nowIso = new Date().toISOString();
    setDb((prev) => {
      const updatedTokens = prev.escrow_tokens.map((t) => {
        if (t.id === tokenId) {
          return {
            ...t,
            status: 'Released',
            released_at: nowIso,
            admin_override_reason: reason
          };
        }
        return t;
      });

      const auditEntry = {
        id: `ledg_adm_${Date.now().toString().slice(-4)}`,
        escrow_token_id: tokenId,
        event_type: 'ADMIN_MANUAL_ESCROW_RELEASE',
        previous_state: 'Held',
        new_state: 'Released',
        amount: 960.00,
        initiated_by: `${activeAdminStaff.name} (Founder / Admin Override)`,
        signature: `sig_ed25519_admin_${Math.random().toString(16).slice(2, 8)}`,
        note: `Manual Escrow Release approved by Operations Admin. Reason: ${reason}`,
        timestamp: nowIso
      };

      return {
        ...prev,
        escrow_tokens: updatedTokens,
        audit_ledger: [auditEntry, ...prev.audit_ledger]
      };
    });
  };

  // Mock AWS S3 Presigned URL Generator
  const generateS3PresignedUrl = (fileName, fileType) => {
    const fileId = Math.random().toString(16).slice(2, 10);
    const key = `vault/uploads/${fileId}_${fileName}`;
    return {
      uploadUrl: `https://workbridge-storage-vault.s3.ap-south-1.amazonaws.com/${key}?X-Amz-Signature=mock_sig_9901`,
      fileKey: key,
      expiresInSeconds: 900
    };
  };

  return (
    <PlatformContext.Provider
      value={{
        db,
        role,
        switchRole,
        activeAdminStaff,
        switchStaffAdmin,
        adminStaffList: ADMIN_STAFF_MEMBERS,
        activeWorkerProfile,
        setActiveWorkerProfile,
        activeEmployerProfile,
        setActiveEmployerProfile,
        activeShift,
        activeEscrowToken,
        timerSeconds,
        formatTimer,
        accruedPayout,
        // Worker actions
        performWorkerOCR,
        performPitchAnalysis,
        updateWorkerCard,
        punchInShift,
        punchOutShift,
        resetDemoShift,
        // Employer actions
        publishGig,
        fundAndUnlockEscrowQR,
        updateEmployerPremise,
        // Communication & Privacy Shield
        sendMaskedMessage,
        flagDisputeSession,
        // Admin actions
        reviewKYCApplication,
        adminForceReleaseEscrow,
        // Cloud simulator
        generateS3PresignedUrl
      }}
    >
      {children}
    </PlatformContext.Provider>
  );
};

export const usePlatform = () => useContext(PlatformContext);

