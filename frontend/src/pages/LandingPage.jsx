import "../App.css";
import { Link, useNavigate } from 'react-router-dom';


export default function LandingPage() {
      const router = useNavigate();

    return (
        <div className='landingPageContainer'>
            <nav>
                <div className='navHeader'>
                    <h2><i>FrameIn</i></h2>
                </div>
                <div className='navlist'>
                    <button className="navLink navLinkGuest" onClick={() => router("/guest-meeting")}>
                        Join as Guest
                    </button>
                    <button className="navLink" onClick={() => router("/auth")}>
                        Register
                    </button>
                    <button className="navLogin" onClick={() => router("/auth")} role="button">
                        Login
                    </button>
                </div>
            </nav>


            <div className="landingMainContainer">
                <div>
                    <h1><span style={{ color: "#FF9839" }}>In a Frame</span> with your loved Ones</h1>

                    <p>Distance ends at the frame</p>
                    <div role='button'>
                        <Link to={"/auth"}>Get Started</Link>
                    </div>
                </div>
                <div>

                    <img src="/logo1.svg" alt="" />

                </div>
            </div>



        </div>
    )
}