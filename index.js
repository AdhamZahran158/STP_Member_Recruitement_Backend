require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { PrismaClient } = require('@prisma/client');

const app = express();
const PORT = process.env.PORT || 5000;

let prisma;
function getPrisma() {
  if (!prisma) prisma = new PrismaClient();
  return prisma;
}

app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.options('*', cors());
app.use(express.json());

const ACADEMIC_YEAR_MAP = {
  '1st year': 'FIRST_YEAR', '1st Year': 'FIRST_YEAR', FIRST_YEAR: 'FIRST_YEAR',
  '2nd year': 'SECOND_YEAR', '2nd Year': 'SECOND_YEAR', SECOND_YEAR: 'SECOND_YEAR',
  '3rd year': 'THIRD_YEAR', '3rd Year': 'THIRD_YEAR', THIRD_YEAR: 'THIRD_YEAR',
  '4th year': 'FOURTH_YEAR', '4th Year': 'FOURTH_YEAR', FOURTH_YEAR: 'FOURTH_YEAR',
  '5th year': 'FIFTH_YEAR', '5th Year': 'FIFTH_YEAR', FIFTH_YEAR: 'FIFTH_YEAR',
  Graduate: 'GRADUATE', GRADUATE: 'GRADUATE',
};

const COMMITTEES = new Set([
  'BUSINESS_DEVELOPMENT', 'PUBLIC_RELATIONS', 'ACADEMIC_RELATIONS',
  'GRAPHIC_DESIGN', 'MARKETING', 'PHOTOGRAPHY', 'VIDEO_EDITING',
  'STARTUPS', 'ROBOTICS', 'PERSONAL_DEVELOPMENT', 'FILM_MAKING',
  'SUPPLY_CHAIN', 'DCR', 'FRONTEND', 'BACKEND', 'PEOPLE_AND_CULTURE', 'QUALITY_CONTROL',
  'EMBEDDED_FIRMWARE', 'EMBEDDED_AI', 'AGENTIC_AI',
]);

function toBoolean(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  if (['yes', 'true', '1'].includes(normalized)) return true;
  if (['no', 'false', '0'].includes(normalized)) return false;
  return null;
}

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

app.get(['/', '/api/health', '/api/test'], async (_req, res) => {
  try {
    const applicantCount = await getPrisma().applicant.count();
    res.json({
      success: true,
      message: 'STP Members Recruitment Backend API is active and running!',
      database: 'Connected to Neon PostgreSQL',
      totalApplicationsInDatabase: applicantCount,
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || 'development',
    });
  } catch (error) {
    console.error('Database connection test error:', error);
    res.status(500).json({
      success: false,
      message: 'Backend API is running, but database connection failed',
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }
});

app.post('/api/applications', async (req, res) => {
  const body = req.body || {};
  const applicant = body.applicantDetails || {};
  const selection = body.stpAndCommitteeSelection || {};
  const answers = body.applicationQuestions || {};

  if (!body.applicantDetails || !body.stpAndCommitteeSelection || !body.applicationQuestions) {
    return res.status(400).json({ success: false, message: 'Invalid application payload' });
  }

  const requiredFields = [
    [applicant.fullName, 'Full name'], [applicant.phone, 'Phone number'],
    [applicant.email, 'Email address'], [applicant.university, 'University'],
    [applicant.faculty, 'Faculty'], [applicant.department, 'Department / major'],
    [applicant.whyJoinStp, 'Reason for joining STP'],
    [answers.learningGoals, 'Learning goals'],
  ];
  const missing = requiredFields.find(([value]) => !text(value));
  if (missing) return res.status(400).json({ success: false, message: `${missing[1]} is required` });

  const phone = text(applicant.phone);
  const whatsappNumber = text(applicant.whatsappNumber);
  const phonePattern = /^(0\d{10}|\+20\d{10})$/;
  if (!phonePattern.test(phone)) {
    return res.status(400).json({ success: false, message: 'Invalid phone number' });
  }
  if (whatsappNumber && !phonePattern.test(whatsappNumber)) {
    return res.status(400).json({ success: false, message: 'Invalid WhatsApp number' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(applicant.email))) {
    return res.status(400).json({ success: false, message: 'Invalid email address' });
  }

  const academicYear = ACADEMIC_YEAR_MAP[applicant.academicYear];
  if (!academicYear) return res.status(400).json({ success: false, message: 'Invalid academic year value' });

  if (!['Friends', 'Media', 'Other'].includes(applicant.heardAboutStp)) {
    return res.status(400).json({ success: false, message: 'Invalid source value' });
  }
  const hasStudentActivitiesExperience = toBoolean(applicant.hasStudentActivitiesExperience);
  const currentlyInOtherActivities = toBoolean(answers.currentlyInOtherActivities);
  if (hasStudentActivitiesExperience === null) {
    return res.status(400).json({ success: false, message: 'Invalid previous activities answer' });
  }
  if (currentlyInOtherActivities === null) {
    return res.status(400).json({ success: false, message: 'Invalid current activities answer' });
  }

  const firstCommittee = selection.firstCommittee;
  const secondCommittee = selection.secondCommittee;
  if (!COMMITTEES.has(firstCommittee)) {
    return res.status(400).json({ success: false, message: 'Invalid first preference committee' });
  }
  if (!COMMITTEES.has(secondCommittee)) {
    return res.status(400).json({ success: false, message: 'Invalid second preference committee' });
  }
  if (firstCommittee === secondCommittee) {
    return res.status(400).json({ success: false, message: 'Committee preferences must be different' });
  }

  try {
    const newApplicant = await getPrisma().applicant.create({
      data: {
        name: text(applicant.fullName),
        phone,
        whatsapp_number: whatsappNumber || null,
        email: text(applicant.email),
        university: text(applicant.university),
        faculty: text(applicant.faculty),
        department: text(applicant.department),
        academic_year: academicYear,
        heard_about_stp: applicant.heardAboutStp,
        why_join_stp: text(applicant.whyJoinStp),
        has_student_activities_experience: hasStudentActivitiesExperience,
        student_activities_experience: hasStudentActivitiesExperience ? (text(applicant.studentActivitiesExperience) || null) : null,
        first_committee: firstCommittee,
        second_committee: secondCommittee,
        learning_goals: text(answers.learningGoals),
        currently_in_other_activities: currentlyInOtherActivities,
        additional_information: text(answers.additionalInformation) || null,
      },
    });

    return res.status(201).json({ success: true, message: 'Application submitted successfully', data: newApplicant });
  } catch (error) {
    console.error('Error submitting application:', error);
    return res.status(500).json({ success: false, message: 'Internal server error while saving application', error: error.message });
  }
});

app.get('/api/applications', async (_req, res) => {
  try {
    const applications = await getPrisma().applicant.findMany({ orderBy: { createdAt: 'desc' } });
    res.json({ success: true, count: applications.length, data: applications });
  } catch (error) {
    console.error('Error fetching applications:', error);
    res.status(500).json({ success: false, message: 'Failed to retrieve applications', error: error.message });
  }
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`STP Backend Server running on port ${PORT}`));
}

module.exports = app;
