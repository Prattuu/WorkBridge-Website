import { db } from '../config/db.js';
import crypto from 'crypto';

function calculateHaversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth radius in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return parseFloat((R * c).toFixed(2));
}

export const getHyperlocalGigs = async (req, res) => {
  try {
    const workerLat = parseFloat(req.query.lat) || 28.4744;
    const workerLng = parseFloat(req.query.lng) || 77.5040;
    const radiusLimit = parseFloat(req.query.radius) || 15.0; // 10–15 km

    const gigs = db.jobs.map(gig => {
      const gigLat = gig.geo_lat || 28.4744;
      const gigLng = gig.geo_lng || 77.5040;
      const distance = calculateHaversineDistance(workerLat, workerLng, gigLat, gigLng);
      const employer = db.employer_profiles.find(e => e.employer_id === gig.employer_id || e.id === gig.employer_id) || {};
      const escrow = db.payments_escrow.find(t => t.job_id === (gig.job_id || gig.id));

      return {
        id: gig.job_id || gig.id,
        job_id: gig.job_id || gig.id,
        type: gig.duration_type || 'hourly',
        title: gig.title,
        skill: gig.domain || gig.category || 'Cafe Barista',
        domain: gig.domain || gig.category || 'Cafe Barista',
        category: gig.category || gig.domain || 'Service',
        location: gig.address || gig.location || employer.business_address || 'Sector Alpha-1, Greater Noida',
        address: gig.address || gig.location || 'Sector Alpha-1, Greater Noida',
        pincode: gig.pincode || '201310',
        pay: `₹${gig.hourly_rate || 120} / hr`,
        hourly_rate: gig.hourly_rate || 120,
        estimated_hours: gig.estimated_hours || 4,
        pay_amount: gig.pay_amount || gig.total_amount || 480,
        total_amount: gig.total_amount || gig.pay_amount || 480,
        duration: gig.duration_label || `${gig.estimated_hours || 4} Hours Shift`,
        shop: gig.shop_name || employer.business_name || employer.company_name || "Sunny's Brew Cafe",
        owner: gig.owner_name || 'Employer',
        imageBadge: gig.image_badge || (gig.domain?.includes('Cafe') ? '☕' : gig.domain?.includes('Warehouse') || gig.domain?.includes('Packaging') ? '📦' : '🏪'),
        aboutCafe: gig.description || 'Verified local shift with escrow guarantee.',
        distance_km: distance,
        within_geofence: distance <= (gig.geo_radius_km || radiusLimit),
        status: gig.status || 'OPEN',
        matched_worker_id: gig.matched_worker_id,
        escrow_status: escrow ? (escrow.payment_status || escrow.status) : 'LOCKED',
        qr_stage: escrow ? escrow.qr_stage : 0,
        created_at: gig.created_at
      };
    });

    const sortedGigs = gigs.sort((a, b) => (new Date(b.created_at || 0) - new Date(a.created_at || 0)));

    return res.json({
      success: true,
      worker_location: { lat: workerLat, lng: workerLng },
      geo_fence_radius_km: radiusLimit,
      count: sortedGigs.length,
      gigs: sortedGigs
    });
  } catch (error) {
    console.error('Error fetching gigs:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const createGig = async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      hourly_rate,
      estimated_hours,
      location,
      pincode,
      shop_name,
      owner_name,
      duration_type = 'hourly'
    } = req.body;

    if (!title || !hourly_rate) {
      return res.status(400).json({ success: false, message: 'Title and hourly rate are required.' });
    }

    const rate = Math.max(60, Number(hourly_rate) || 60); // strictly >= ₹60/hr wage floor
    const hours = Number(estimated_hours) || 4;
    const baseTotal = parseFloat((rate * hours).toFixed(2));
    const platformFee = parseFloat((baseTotal * 0.12).toFixed(2)); // 12% fee
    const gstOnFee = parseFloat((platformFee * 0.18).toFixed(2)); // 18% GST
    const convenienceCharge = 5.00;
    const totalPaid = parseFloat((baseTotal + platformFee + gstOnFee + convenienceCharge).toFixed(2));

    const jobId = `job_${Date.now().toString().slice(-4)}`;
    const employer = db.employer_profiles[0] || { employer_id: 'emp_prf_001', user_id: 'usr_emp_001', business_name: "Sunny's Brew Cafe" };

    const newJob = {
      job_id: jobId,
      id: jobId,
      employer_id: employer.employer_id || employer.id,
      title,
      domain: category || 'Cafe Barista',
      category: category || 'Cafe Barista',
      shop_name: shop_name || employer.business_name || employer.company_name || "Sunny's Brew Cafe",
      owner_name: owner_name || 'Employer',
      description: description || 'Hyperlocal shift with single-token escrow settlement.',
      duration_type,
      duration_label: `${hours} Hours Shift`,
      hourly_rate: rate,
      estimated_hours: hours,
      pay_amount: baseTotal,
      total_amount: baseTotal,
      address: location || 'Sector Alpha-1 Commercial Plaza, Greater Noida',
      location: location || 'Sector Alpha-1, Greater Noida',
      pincode: pincode || '201310',
      geo_lat: 28.4744,
      geo_lng: 77.5040,
      geo_radius_km: 15.0,
      image_badge: category?.includes('Warehouse') || category?.includes('Packaging') ? '📦' : category?.includes('Cashier') ? '🏪' : '☕',
      matched_worker_id: null,
      status: 'OPEN',
      created_at: new Date().toISOString()
    };

    db.jobs.unshift(newJob);

    // Increment employer total jobs
    if (employer.total_jobs_posted !== undefined) {
      employer.total_jobs_posted += 1;
    }

    // Automatically create single-token escrow record in payments_escrow
    const tokenHash = '0x' + crypto.createHash('sha256').update(`${jobId}-${employer.employer_id || employer.id}-${Date.now()}`).digest('hex');
    const newEscrow = {
      id: `pay_esc_${Date.now().toString().slice(-4)}`,
      job_id: jobId,
      employer_id: employer.employer_id || employer.id,
      worker_id: null,
      base_pay: baseTotal,
      platform_fee: platformFee,
      total_paid: totalPaid,
      qr_stage: 0, // 0=LOCKED
      payment_status: 'LOCKED',
      status: 'Created',
      amount: totalPaid,
      token_hash: tokenHash,
      updated_at: new Date().toISOString()
    };

    db.payments_escrow.unshift(newEscrow);

    // Persist immediately to disk!
    db.save();

    return res.status(201).json({
      success: true,
      message: 'Job published, single-token escrow locked, and persisted to database.',
      job: newJob,
      escrow: newEscrow
    });
  } catch (error) {
    console.error('Error creating job:', error);
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const applyAndMatchGig = async (req, res) => {
  try {
    const { gigId, workerProfileId, workerName } = req.body;
    const job = db.jobs.find(j => j.job_id === gigId || j.id === gigId);

    if (!job) {
      return res.status(404).json({ success: false, message: 'Job not found.' });
    }

    const worker = db.worker_profiles.find(w => w.worker_id === workerProfileId || w.id === workerProfileId || w.user_id === workerProfileId) || db.worker_profiles[0];
    const workerId = worker ? (worker.worker_id || worker.id) : 'wrk_prf_001';

    job.matched_worker_id = workerId;
    job.status = 'MATCHED';

    // Update or Insert in applications_and_allocations
    let allocation = db.applications_and_allocations.find(a => (a.job_id === gigId || a.job_id === job.job_id) && a.worker_id === workerId);
    if (allocation) {
      allocation.status = 'APPLIED';
      allocation.updated_at = new Date().toISOString();
    } else {
      allocation = {
        id: `alloc_${Date.now().toString().slice(-4)}`,
        job_id: job.job_id || job.id,
        worker_id: workerId,
        employer_id: job.employer_id,
        status: 'APPLIED',
        allocated_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      db.applications_and_allocations.unshift(allocation);
    }

    // Persist immediately to disk!
    db.save();

    return res.json({
      success: true,
      message: 'Worker application saved and persisted to database.',
      job,
      allocation
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateGigEscrowStatus = async (req, res) => {
  try {
    const { gigId, status, workerId } = req.body;
    const job = db.jobs.find(j => j.job_id === gigId || j.id === gigId);
    const worker = db.worker_profiles.find(w => w.worker_id === workerId || w.id === workerId) || db.worker_profiles[0];
    const wId = worker ? (worker.worker_id || worker.id) : 'wrk_prf_001';

    if (job) {
      if (status === 'Held') job.status = 'MATCHED';
      if (status === 'In_Progress') job.status = 'IN_PROGRESS';
      if (status === 'Released') job.status = 'COMPLETED';
      if (workerId) job.matched_worker_id = wId;
    }

    // Update or insert allocation
    let allocation = db.applications_and_allocations.find(a => (a.job_id === gigId || (job && a.job_id === job.job_id)));
    if (allocation) {
      if (status === 'Held') allocation.status = 'HIRED/ALLOCATED';
      if (status === 'In_Progress') allocation.status = 'IN_PROGRESS';
      if (status === 'Released') allocation.status = 'COMPLETED';
      allocation.updated_at = new Date().toISOString();
    } else if (job) {
      allocation = {
        id: `alloc_${Date.now().toString().slice(-4)}`,
        job_id: job.job_id || job.id,
        worker_id: wId,
        employer_id: job.employer_id,
        status: status === 'Released' ? 'COMPLETED' : status === 'In_Progress' ? 'IN_PROGRESS' : 'HIRED/ALLOCATED',
        allocated_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      db.applications_and_allocations.unshift(allocation);
    }

    // Update payments_escrow
    let escrow = db.payments_escrow.find(p => p.job_id === gigId || (job && p.job_id === job.job_id));
    if (escrow) {
      escrow.worker_id = wId;
      escrow.status = status;
      if (status === 'Held') {
        escrow.qr_stage = 0; // LOCKED
        escrow.payment_status = 'IN_ESCROW';
      }
      if (status === 'In_Progress') {
        escrow.qr_stage = 1; // PUNCH_IN
        escrow.payment_status = 'IN_ESCROW';
      }
      if (status === 'Released') {
        escrow.qr_stage = 2; // RELEASED
        escrow.payment_status = 'RELEASED';
        // Credit worker earnings
        if (worker && escrow.base_pay) {
          worker.total_earnings = (Number(worker.total_earnings) || 0) + Number(escrow.base_pay);
          worker.availability_status = 'AVAILABLE';
        }
      }
      escrow.updated_at = new Date().toISOString();
    }

    // Persist immediately to disk!
    db.save();

    return res.json({
      success: true,
      message: `Escrow stage updated to ${status} and persisted to database.`,
      job,
      allocation,
      escrow
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getPresignedS3Url = async (req, res) => {
  try {
    const { fileType, uploadType } = req.body;
    const fileId = crypto.randomBytes(12).toString('hex');
    const extension = fileType === 'video' ? 'webm' : 'pdf';
    const key = `uploads/${uploadType || 'documents'}/${fileId}.${extension}`;
    const presignedUrl = `https://workbridge-storage-vault.s3.ap-south-1.amazonaws.com/${key}`;
    return res.json({ success: true, presigned_url: presignedUrl, file_key: key });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const getContactMaskSession = async (req, res) => {
  try {
    const { gigId } = req.params;
    const session = db.contact_mask_sessions.find(s => s.gig_id === gigId || s.gig_id === Number(gigId)) || {
      id: 'cms_default',
      virtual_proxy_number: '+91 11 6900 8821',
      is_active: true
    };
    return res.json({ success: true, session });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};
