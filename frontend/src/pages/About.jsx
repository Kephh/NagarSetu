import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, MapPin, Target, Users, Zap } from 'lucide-react';
import Footer from '../components/Footer';
import './About.css';

export default function About() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="about-page">
      <div className="about-hero">
        <Link to="/" className="about-back-btn">
          <ArrowLeft size={20} />
          <span>Back</span>
        </Link>
        
        <div className="about-hero-content">
          <div className="about-logo">नS</div>
          <h1>nagarsathi</h1>
          <p className="about-tagline">Bridging Citizens, Communities & Authorities</p>
        </div>
      </div>

      <div className="about-container">
        {/* About Section */}
        <section className="about-section">
          <h2>About nagarsathi</h2>
          <p>
            nagarsathi is a participatory urban governance platform that empowers citizens to report civic issues, 
            track resolutions, and engage meaningfully with authorities and NGOs. Our mission is to transform how 
            cities respond to citizen concerns by making the process transparent, collaborative, and community-driven.
          </p>
        </section>

        {/* Inspiration Section */}
        <section className="about-section">
          <h2>Our Inspiration</h2>
          <div className="inspiration-grid">
            <div className="inspiration-card">
              <MapPin size={32} className="icon" />
              <h3>Smart Cities</h3>
              <p>Building on the Smart Cities Mission to use technology for urban development</p>
            </div>
            <div className="inspiration-card">
              <Users size={32} className="icon" />
              <h3>Community Power</h3>
              <p>Inspired by successful civic platforms that amplify citizen voices</p>
            </div>
            <div className="inspiration-card">
              <Zap size={32} className="icon" />
              <h3>Real-time Action</h3>
              <p>Enabling immediate problem detection and swift response mechanisms</p>
            </div>
            <div className="inspiration-card">
              <Target size={32} className="icon" />
              <h3>Transparency</h3>
              <p>Creating accountability through public tracking of issue resolution</p>
            </div>
          </div>
        </section>

        {/* Objectives Section */}
        <section className="about-section">
          <h2>Our Objectives</h2>
          <div className="objectives-list">
            <div className="objective-item">
              <div className="obj-number">1</div>
              <div className="obj-content">
                <h3>Democratize Urban Reporting</h3>
                <p>Lower barriers for citizens to report issues directly to authorities and access incident tracking</p>
              </div>
            </div>
            <div className="objective-item">
              <div className="obj-number">2</div>
              <div className="obj-content">
                <h3>Build Trust Through Transparency</h3>
                <p>Show real-time status updates, resolutions, and verify that reported issues are being addressed</p>
              </div>
            </div>
            <div className="objective-item">
              <div className="obj-number">3</div>
              <div className="obj-content">
                <h3>Enable Collaborative Solutions</h3>
                <p>Connect citizens, NGOs, and authorities to work together on civic challenges</p>
              </div>
            </div>
            <div className="objective-item">
              <div className="obj-number">4</div>
              <div className="obj-content">
                <h3>Drive Data-Informed Planning</h3>
                <p>Provide authorities with real incident data to prioritize infrastructure and services</p>
              </div>
            </div>
            <div className="objective-item">
              <div className="obj-number">5</div>
              <div className="obj-content">
                <h3>Reward Civic Participation</h3>
                <p>Build a karma system to recognize and incentivize community contributions</p>
              </div>
            </div>
          </div>
        </section>

        {/* Key Features Section */}
        <section className="about-section">
          <h2>Key Features</h2>
          <div className="features-grid">
            <div className="feature-card">
              <h3>📍 Real-time Map View</h3>
              <p>See all reported issues on an interactive map with severity indicators</p>
            </div>
            <div className="feature-card">
              <h3>🗳️ Community Voting</h3>
              <p>Confirm or dispute incidents to build collective assessment of issues</p>
            </div>
            <div className="feature-card">
              <h3>📊 Live Dashboard</h3>
              <p>Authorities and NGOs can track and manage incidents with workflow tools</p>
            </div>
            <div className="feature-card">
              <h3>⚡ Karma System</h3>
              <p>Earn points for quality reporting and community contributions</p>
            </div>
            <div className="feature-card">
              <h3>🔔 Smart Notifications</h3>
              <p>Get updates on incidents you follow and resolutions in your area</p>
            </div>
            <div className="feature-card">
              <h3>🛡️ Safety First</h3>
              <p>Anonymous reporting options for sensitive issues, verified on-ground</p>
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section className="about-section">
          <h2>How It Works</h2>
          <div className="workflow-steps">
            <div className="step">
              <div className="step-number">1</div>
              <h3>Report an Issue</h3>
              <p>Citizens capture photos/videos and report civic issues with location</p>
            </div>
            <div className="step-arrow">→</div>
            <div className="step">
              <div className="step-number">2</div>
              <h3>Community Votes</h3>
              <p>Others confirm or dispute to establish credibility</p>
            </div>
            <div className="step-arrow">→</div>
            <div className="step">
              <div className="step-number">3</div>
              <h3>Authority Action</h3>
              <p>Authorities review and assign to teams for action</p>
            </div>
            <div className="step-arrow">→</div>
            <div className="step">
              <div className="step-number">4</div>
              <h3>Public Resolution</h3>
              <p>Track progress and verify resolution publicly</p>
            </div>
          </div>
        </section>

        {/* Why It Matters Section */}
        <section className="about-section why-matters">
          <h2>Why It Matters</h2>
          <div className="matters-content">
            <div className="matter-point">
              <h3>For Citizens</h3>
              <p>Stop feeling helpless about infrastructure failures. Report issues directly, see them tracked in real-time, and earn recognition for quality civic participation.</p>
            </div>
            <div className="matter-point">
              <h3>For Authorities</h3>
              <p>Access verified incident data directly from the ground. Prioritize resources based on community input and improve response times with crowd-validated reports.</p>
            </div>
            <div className="matter-point">
              <h3>For NGOs</h3>
              <p>Identify gaps in service delivery, coordinate volunteer efforts with authorities, and maximize impact through data-driven community engagement.</p>
            </div>
          </div>
        </section>

        {/* CTA Section */}
        <section className="about-section about-cta">
          <h2>Join the Movement</h2>
          <p>Help build smarter, more responsive cities. Every report, every vote, every update makes a difference.</p>
          <Link to="/" className="btn btn-primary">Start Reporting Now</Link>
        </section>
      </div>

      <Footer />
    </div>
  );
}
