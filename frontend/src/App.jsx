import { Routes, Route } from 'react-router-dom';
import LandingPage from './pages/LandingPage.jsx';
import './App.css'
import Authentication from './pages/Authentication.jsx';
import { AuthProvider } from './contexts/AuthContext.jsx';
import VideoMeetComponent from './pages/VideoMeetComponent.jsx';
import History from './pages/History.jsx';
import HomeComponent from './pages/Home.jsx';
import withAuth from './utils/withAuth.jsx';
import MeetingSummary from './pages/MeetingSummary.jsx';
const ProtectedHome = withAuth(HomeComponent);
const ProtectedHistory = withAuth(History);

function App() {

  return (
    <div className="App">
      <AuthProvider> 
       <Routes>
         <Route path="/" element={<LandingPage/>}  />
          <Route path="/auth" element={<Authentication/>} />
          <Route path='/home' element={<ProtectedHome/>}  />
          <Route path='/history' element={<ProtectedHistory/>} ></Route>
          <Route path='/summary/:sessionId' element={<MeetingSummary/>} />
           <Route path="/:url" element={<VideoMeetComponent/>} />
        </Routes>
      </AuthProvider>
    </div>
    

  );

}  
export default App;
