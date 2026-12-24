    use std::collections::HashMap;
    use std::sync::Mutex;

    use super::{
        check_auth_action_rate_limit, check_login_rate_limit, AuthActionRateLimit, LoginRateLimit,
    };

    #[test]
    fn auth_action_limit_is_separate_from_login_limit() {
        let limit: AuthActionRateLimit = Mutex::new(HashMap::new());
        for _ in 0..3 {
            assert!(check_auth_action_rate_limit(&limit, "register", "127.0.0.1").is_ok());
        }
        assert!(check_auth_action_rate_limit(&limit, "register", "127.0.0.1").is_err());
        let login_limit: LoginRateLimit = Mutex::new(HashMap::new());
        assert!(check_login_rate_limit(&login_limit, "127.0.0.1").is_ok());
    }

    #[test]
    fn different_auth_actions_do_not_share_a_bucket() {
        let limit: AuthActionRateLimit = Mutex::new(HashMap::new());
        for _ in 0..3 {
            assert!(check_auth_action_rate_limit(&limit, "register", "127.0.0.1").is_ok());
        }
        assert!(check_auth_action_rate_limit(&limit, "password-reset", "127.0.0.1").is_ok());
    }
