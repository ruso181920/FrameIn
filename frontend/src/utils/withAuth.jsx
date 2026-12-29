import { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom"

const withAuth = (WrappedComponent ) => {
    const AuthComponent = (props) => {
        const router = useNavigate();
        const [isAuthorized, setIsAuthorized] = useState(false);

        useEffect(() => {
            const validateToken = async () => {
                const token = localStorage.getItem("token");
                if (!token) {
                    router("/auth");
                    return;
                }

                try {
                    await axios.get(
                        `${import.meta.env.VITE_API_URL || "http://localhost:3000/api/v1/users"}/validate_token`,
                        { headers: { Authorization: `Bearer ${token}` } }
                    );
                    setIsAuthorized(true);
                } catch {
                    localStorage.removeItem("token");
                    router("/auth");
                }
            };

            validateToken();
        }, [router])

        return isAuthorized ? <WrappedComponent {...props} /> : null
    }

    return AuthComponent;
}

export default withAuth;