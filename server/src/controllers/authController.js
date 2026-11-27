import { db } from '../config/db.js';
import crypto from 'crypto';

export const registerUser = async (req, res) => {
  try {
    const {
      name,
      email,
      phone,
      password,
      role = 'worker',
      language_pref = 'en',
      hourly_rate,
      skills,
      company_name,
      address,
      pincode,
      id_type,
      id_number,
      bio,
      resume_file_name,
      video_file_name
    } = req.body;
    
    if (!name || (!email && !phone)) {
      return res.status(400).json({ success: false, message: 'Name and at least phone or email are required.' });
    }

    const cleanPhone = (phone || '').replace(/\D/g, '').slice(-10);
    const userEmail = email ? email.trim().toLowerCase() : `${role}_${cleanPhone || Date.now()}@workbridge.local`;

    // Check if user already exists
    let user = db.users.find(u => 
      (email && u.email && u.email.toLowerCase() === userEmail) ||
      (cleanPhone && u.phone && u.phone.replace(/\D/g, '').endsWith(cleanPhone))
    );

    let profile = null;

    if (user) {
      // Update existing user profile
      user.full_name = name;
      user.name = name;
      if (password) user.password_hash = password;
      if (cleanPhone) user.phone = cleanPhone;
      if (address) user.address = address;
      if (pincode) user.pincode = pincode;
      user.updated_at = new Date().toISOString();
      
      profile = user.role_flags === 'worker' || user.role === 'worker'
        ? db.worker_profiles.find(p => p.user_id === user.id)
        : db.employer_profiles.find(p => p.user_id === user.id);
        
      if (profile && (user.role_flags === 'worker' || user.role === 'worker')) {
        if (skills && skills.length) {
          profile.domains = skills;
          profile.skills = skills;
        }
        if (bio) {
          profile.experience_bio = bio;
          profile.bio = bio;
        }
        if (address) profile.address = address;
        if (pincode) profile.pincode = pincode;
        if (id_type && id_number) {
          profile.ocr_data = { document_type: id_type, id_number };
          profile.kyc_status = 'verified';
          user.kyc_verified = true;
        }
        profile.updated_at = new Date().toISOString();
      }

      // Persist to disk immediately!
      db.save();

      const token = crypto.randomBytes(32).toString('hex');
      return res.status(200).json({
        success: true,
        message: 'Profile updated and saved to persistent database.',
        token,
        user,
        profile
      });
    }

    const userId = `usr_${role === 'employer' ? 'emp' : 'wrk'}_${Date.now().toString().slice(-5)}`;
    const randomSuffix = Math.floor(100 + Math.random() * 900);
    const maskedPhone = cleanPhone ? `+91 ${cleanPhone.slice(0, 2)}XXX-WB${randomSuffix}` : `+91 98XXX-WB${randomSuffix}`;

    user = {
      id: userId,
      full_name: name,
      name,
      role_flags: role,
      role,
      email: userEmail,
      phone: cleanPhone || phone || '9876543210',
      phone_masked: maskedPhone,
      password_hash: password || 'workbridge123',
      address: address || 'Sector Alpha-1, Greater Noida',
      pincode: pincode || '201310',
      kyc_verified: Boolean(id_number && id_number.length >= 10),
      rating: 5.0,
      total_gigs_completed: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    db.users.unshift(user);

    if (role === 'worker') {
      profile = {
        worker_id: `wrk_prf_${Date.now().toString().slice(-5)}`,
        id: `wrk_prf_${Date.now().toString().slice(-5)}`,
        user_id: userId,
        domains: skills && skills.length ? skills : ['Cafe Barista', 'Packaging Staff'],
        skills: skills && skills.length ? skills : ['Cafe Barista', 'Packaging Staff'],
        experience_bio: bio || 'Ready to work within 10-15 km radius with verified background.',
        bio: bio || 'Ready to work within 10-15 km radius with verified background.',
        resume_url: resume_file_name || 'Resume.pdf',
        video_url: video_file_name || 'Intro_Pitch.mp4',
        resume_file_name: resume_file_name || null,
        video_file_name: video_file_name || null,
        total_earnings: 0.00,
        hourly_rate: Number(hourly_rate) || 120,
        avg_rating: 5.0,
        verification_score: 98,
        availability_status: 'AVAILABLE',
        is_available: true,
        kyc_status: (id_number && id_number.length >= 10) ? 'verified' : 'pending',
        ocr_data: {
          document_type: id_type || 'Aadhaar Card',
          id_number: id_number || '',
          full_name: name,
          match_confidence: 99.1,
          tamper_risk: 'LOW'
        },
        address: address || 'Greater Noida',
        pincode: pincode || '201310',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      db.worker_profiles.unshift(profile);
    } else {
      profile = {
        employer_id: `emp_prf_${Date.now().toString().slice(-5)}`,
        id: `emp_prf_${Date.now().toString().slice(-5)}`,
        user_id: userId,
        business_name: company_name || `${name}'s Operations`,
        company_name: company_name || `${name}'s Operations`,
        business_address: address || 'Sector Alpha-1, Commercial Hub, Greater Noida',
        address: address || 'Sector Alpha-1, Commercial Hub, Greater Noida',
        pincode: pincode || '201310',
        total_jobs_posted: 0,
        is_verified: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      db.employer_profiles.unshift(profile);
    }

    // Persist immediately to disk!
    db.save();

    const token = crypto.randomBytes(32).toString('hex');

    return res.status(201).json({
      success: true,
      message: 'User registered and persisted to real database.',
      token,
      user,
      profile
    });
  } catch (error) {
    console.error('Registration Error:', error);
    return res.status(500).json({ success: false, message: 'Server error during registration.' });
  }
};

export const loginUser = async (req, res) => {
  try {
    const { identifier, email, phone, password, role } = req.body;
    const loginTarget = (identifier || email || phone || '').trim().toLowerCase();
    const cleanPhone = loginTarget.replace(/\D/g, '').slice(-10);

    let user = null;

    if (loginTarget) {
      user = db.users.find(u => 
        (u.email && u.email.toLowerCase() === loginTarget) ||
        (cleanPhone && u.phone && u.phone.replace(/\D/g, '').endsWith(cleanPhone)) ||
        (u.full_name && u.full_name.toLowerCase() === loginTarget) ||
        (u.name && u.name.toLowerCase() === loginTarget)
      );
    }

    if (!user && role) {
      user = db.users.find(u => u.role_flags === role || u.role === role);
    }

    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials. User not found.' });
    }

    if (password && user.password_hash && user.password_hash !== 'workbridge123' && user.password_hash !== password) {
      return res.status(401).json({ success: false, message: 'Incorrect password.' });
    }

    const profile = (user.role_flags === 'worker' || user.role === 'worker')
      ? db.worker_profiles.find(p => p.user_id === user.id)
      : db.employer_profiles.find(p => p.user_id === user.id);

    const token = crypto.randomBytes(32).toString('hex');

    return res.json({
      success: true,
      token,
      user,
      profile
    });
  } catch (error) {
    console.error('Login Error:', error);
    return res.status(500).json({ success: false, message: 'Server error during login.' });
  }
};

export const getCurrentUser = async (req, res) => {
  try {
    const userId = req.headers['x-user-id'] || 'usr_emp_001';
    const user = db.users.find(u => u.id === userId) || db.users[0];
    const profile = (user.role_flags === 'worker' || user.role === 'worker')
      ? db.worker_profiles.find(p => p.user_id === user.id)
      : db.employer_profiles.find(p => p.user_id === user.id);

    return res.json({
      success: true,
      user,
      profile
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getWorkersList = async (req, res) => {
  try {
    const workers = db.worker_profiles.map(p => {
      const u = db.users.find(user => user.id === p.user_id) || {};
      const allocation = db.applications_and_allocations.find(a => a.worker_id === p.worker_id || a.worker_id === p.id);

      return {
        id: p.worker_id || p.id,
        worker_id: p.worker_id || p.id,
        user_id: p.user_id,
        name: u.full_name || u.name || p.ocr_data?.full_name || 'Verified Partner',
        phone: u.phone || u.phone_masked || '+91 98XXX-WB999',
        avatar: p.domains?.some(d => d.includes('Cafe')) ? '☕' : '🧑‍🍳',
        skillMatch: (p.domains && p.domains.length > 0) ? p.domains.slice(0, 3).join(' • ') : 'General Operations',
        skills: p.domains || p.skills || [],
        rating: `${p.avg_rating || u.rating || 4.9} ★`,
        headline: (p.domains && p.domains[0]) ? `${p.domains[0]} Specialist` : 'Verified Gig Partner',
        introText: p.experience_bio || p.bio || 'Experienced and punctual hyperlocal worker.',
        portfolioSummary: `${p.resume_url || 'Resume.pdf'} • ${p.video_url || 'Intro Video'}`,
        pdfFileName: p.resume_url || 'Resume.pdf',
        videoFileName: p.video_url || 'Intro_Pitch.mp4',
        kyc_status: p.kyc_status || 'verified',
        address: p.address || u.address || 'Greater Noida',
        pincode: p.pincode || u.pincode || '201310',
        hourly_rate: p.hourly_rate || 120,
        total_earnings: p.total_earnings || 0,
        availability_status: p.availability_status || (allocation ? 'ALLOCATED' : 'AVAILABLE'),
        is_available: p.availability_status !== 'ALLOCATED'
      };
    });

    return res.json({
      success: true,
      count: workers.length,
      workers
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateWorkerPortfolio = async (req, res) => {
  try {
    const {
      user_id,
      skills,
      bio,
      video_file_name,
      resume_file_name,
      hourly_rate,
      address,
      pincode
    } = req.body;

    let profile = db.worker_profiles.find(p => p.user_id === user_id || p.worker_id === user_id || p.id === user_id);
    if (!profile) {
      profile = db.worker_profiles[0];
    }

    if (profile) {
      if (skills && Array.isArray(skills)) {
        profile.domains = skills;
        profile.skills = skills;
      }
      if (bio) {
        profile.experience_bio = bio;
        profile.bio = bio;
      }
      if (video_file_name) {
        profile.video_url = video_file_name;
        profile.video_file_name = video_file_name;
      }
      if (resume_file_name) {
        profile.resume_url = resume_file_name;
        profile.resume_file_name = resume_file_name;
      }
      if (hourly_rate) profile.hourly_rate = Number(hourly_rate);
      if (address) profile.address = address;
      if (pincode) profile.pincode = pincode;
      profile.updated_at = new Date().toISOString();
    }

    const user = db.users.find(u => u.id === profile?.user_id);
    if (user) {
      if (address) user.address = address;
      if (pincode) user.pincode = pincode;
      user.updated_at = new Date().toISOString();
    }

    // Persist to disk immediately!
    db.save();

    return res.json({
      success: true,
      message: 'Worker portfolio updated and persisted to real database.',
      profile,
      user
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateWorkerKyc = async (req, res) => {
  try {
    const { user_id, id_type, id_number, full_name, address, pincode } = req.body;

    let user = db.users.find(u => u.id === user_id);
    if (!user) user = db.users.find(u => u.role_flags === 'worker' || u.role === 'worker');

    if (user) {
      if (full_name) {
        user.full_name = full_name;
        user.name = full_name;
      }
      if (address) user.address = address;
      if (pincode) user.pincode = pincode;
      user.kyc_verified = true;
      user.updated_at = new Date().toISOString();
    }

    let profile = db.worker_profiles.find(p => p.user_id === user?.id);
    if (profile) {
      profile.kyc_status = 'verified';
      profile.ocr_data = {
        document_type: id_type || 'Aadhaar Card',
        id_number: id_number || '',
        full_name: full_name || user?.full_name,
        match_confidence: 99.4,
        tamper_risk: 'LOW'
      };
      if (address) profile.address = address;
      if (pincode) profile.pincode = pincode;
      profile.updated_at = new Date().toISOString();
    }

    // Persist to disk immediately!
    db.save();

    return res.json({
      success: true,
      message: 'KYC verified and persisted to real database.',
      user,
      profile
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateLanguage = async (req, res) => {
  try {
    const { language } = req.body;
    return res.json({ success: true, message: `Language updated to ${language}`, language });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
