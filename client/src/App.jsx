import { Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './components/AppLayout';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Terms from './pages/Terms';
import IdeaGenerator from './pages/IdeaGenerator';
import ProjectReport from './pages/ProjectReport';
import ProblemStatementGenerator from './pages/ProblemStatementGenerator';
import ResearchPapers from './pages/ResearchPapers';
import FeasibilityAnalysis from './pages/FeasibilityAnalysis';
import FeasibilityReportPage from './pages/FeasibilityReportPage';
import GlobalLoading from './components/GlobalLoading';
import TechnologyStack from './pages/TechnologyStack';
import ProjectProgress from './pages/ProjectProgress';
import ProjectRoadmap from './pages/ProjectRoadmap';
import WeeklyPlanning from './pages/WeeklyPlanning';
import SkillGapIdentification from './pages/SkillGapIdentification';
import RoleRecommendation from './pages/roleRecommendations';
import TeamMatching from './pages/TeamMatching';
import Invitations from './pages/Invitations';
import AssessmentMvp from './pages/AssessmentMvp';

export default function App() {
  return (
    <>
      <GlobalLoading />
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/terms" element={<Terms />} />

          <Route element={<ProtectedRoute />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/project-mentor/idea-generator" element={<IdeaGenerator />} />
            <Route path="/project-mentor/problem-statement" element={<ProblemStatementGenerator />} />
            <Route path="/project-mentor/research-papers" element={<ResearchPapers />} />
            <Route path="/project-mentor/feasibility" element={<FeasibilityAnalysis />} />
            <Route path="/project-mentor/technology-stack" element={<TechnologyStack />} />
            <Route path="/project-mentor/progress" element={<ProjectProgress />} />
            <Route path="/project-mentor/roadmap" element={<ProjectRoadmap />} />
            <Route path="/project-mentor/weekly-planning" element={<WeeklyPlanning />} />
            <Route path="/team-matchmaker/skill-gap" element={<SkillGapIdentification />} />
            <Route path="/team-matchmaker/role-recommendation" element={<RoleRecommendation />} />
            <Route path="/team-matchmaker/skill-matching" element={<TeamMatching />} />
            <Route path="/my-invitations" element={<Invitations />} />
            <Route path="/verified-skills" element={<AssessmentMvp />} />
            <Route path="/project-mentor/feasibility/report/:id" element={<FeasibilityReportPage />} />
            <Route path="/project-mentor/report/:ideaId" element={<ProjectReport />} />
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
    </>
  );
}
