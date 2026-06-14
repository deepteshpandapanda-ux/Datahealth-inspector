/**
 * Sample high-fidelity CSV datasets for testing and demonstration.
 * Designed to showcase recruiting integrity, candidates sourcing, and general analytics anomalies.
 */

export interface SampleDatasetInfo {
  id: string;
  name: string;
  description: string;
  icon: string;
  csvContent: string;
}

export const SAMPLE_DATASETS: SampleDatasetInfo[] = [
  {
    id: "recruiting-integrity",
    name: "Candidate Application Pool.csv",
    description: "High-density candidate directory tracker containing duplicates, outliers (unrealistic experience), missing evaluation notes, and high cardinal email indices.",
    icon: "Users",
    csvContent: `CandidateID,Full Name,Email,Years of Experience,Education Level,Applied Position,Interview Score,Source Channel,Hire Decision
C-001,John Doe,john.doe@gmail.com,4,Bachelors,Software Engineer,85,LinkedIn,Yes
C-002,Jane Smith,jane.smith@recruiter.com,6,Masters,Data Scientist,92,Referral,Yes
C-003,Alex Johnson,alex.j@outlook.com,2,Bachelors,Frontend Developer,74,LinkedIn,No
C-004,Amira Vance,amira.v@gmail.com,1,Bachelors,UX Researcher,,Glassdoor,Pending
C-005,Bo Lin,bo.lin@hiring.com,5,PhD,AI Researcher,95,Referral,Yes
C-006,Sarah Connor,sconnor@cyberdyne.org,15,Bachelors,Product Manager,88,Indeed,Yes
C-007,Marcus Wright,mwright@cyberdyne.org,0,None,Software Engineer,50,Indeed,No
C-008,Diana Prince,diana.prince@themyscira.gov,7,Masters,Product Manager,99,LinkedIn,Yes
C-009,Clark Kent,super.scribe@dailyplanet.co,10,Bachelors,Tech Recruiter,90,Indeed,Yes
C-010,Bruce Wayne,batman@waynecorp.com,90,PhD,Engineering Director,100,Referral,Yes
C-011,Peter Parker,spidey@dailybugle.net,1,Bachelors,Frontend Developer,,Indeed,Pending
C-011,Peter Parker,spidey@dailybugle.net,1,Bachelors,Frontend Developer,,Indeed,Pending
C-013,Tony Stark,tony@starkindustries.com,15,PhD,Engineering Director,98,Referral,Yes
C-014,Wanda Maximoff,wanda.m@witch.net,3,Masters,Software Engineer,82,Indeed,No
C-015,Steve Rogers,cap.america@vanguard.mil,,Bachelors,Product Manager,78,LinkedIn,Yes
C-016,Natasha Romanoff,black.widow@shield.corp,8,Masters,Security Engineer,94,Indeed,Yes
C-017,Thor Odinson,thor@asgard.org,150,PhD,Engineering Director,80,Referral,No
C-018,Clint Barton,hawkeye@shield.corp,5,Bachelors,UX Researcher,81,Glassdoor,No
C-015,Steve Rogers,cap.america@vanguard.mil,,Bachelors,Product Manager,78,LinkedIn,Yes
C-020,Arthur Curry,aquaman@atlantis.gov,2,Bachelors,QA Engineer,,Glassdoor,Pending
`
  },
  {
    id: "recruitment-funnel-skewed",
    name: "Recruiting Funnel Rates.csv",
    description: "A dataset displaying marketing sourcing statistics with severe statistical skewness, constant metrics, and missing conversion indicators.",
    icon: "TrendingUp",
    csvContent: `CampaignID,Source Channel,Ad Spend,Candidates Screened,Assigned Reviewer,Conversion Rate,Cost Per Screen,Funnel Active
CAMP-101,LinkedIn Ads,5200,45,Lead Recruiter,0.086,115.55,True
CAMP-102,Indeed Sponsor,6800,120,Lead Recruiter,0.112,56.66,True
CAMP-103,Glassdoor Premium,3100,18,Lead Recruiter,0.042,172.22,True
CAMP-104,Google Careers,1400,2,Lead Recruiter,,700.00,True
CAMP-105,Tech Intern Fair,850,22,Lead Recruiter,0.180,38.63,True
CAMP-106,GitHub Dev Target,9500,41,Lead Recruiter,0.054,231.70,True
CAMP-107,X Developer Ad,450,1,Lead Recruiter,,450.00,True
CAMP-108,Product Hunt Job,2400,32,Lead Recruiter,0.125,75.00,True
CAMP-109,WeWorkRemotely,4800,50,Lead Recruiter,0.090,96.00,True
CAMP-110,StackOverflow,11500,135,Lead Recruiter,0.138,85.18,True
`
  }
];
