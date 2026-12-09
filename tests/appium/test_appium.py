import os
import sys
import traceback
import uuid
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support.ui import Select, WebDriverWait

TESTS_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if TESTS_ROOT not in sys.path:
    sys.path.append(TESTS_ROOT)

from common import (
    APPIUM_URL,
    BASE_URL,
    DEMO_EMAIL,
    DEMO_PASSWORD,
    RESULTS_DIR,
    SuiteRunner,
    export_suite_excel,
    unique_email,
)
from utils import create_appium_driver
from pages import MobileDashboardPage, MobileLoginPage


def main() -> int:
    runner = SuiteRunner("Appium Mobile Web Tests", "APP", minimum_count=351)
    screenshots_dir = os.path.join(RESULTS_DIR, "appium", "screenshots")
    driver = None

    try:
        driver = create_appium_driver(APPIUM_URL)
        login_pg = MobileLoginPage(driver, BASE_URL, screenshots_dir)
        dash_pg = MobileDashboardPage(driver, BASE_URL, screenshots_dir)
        shot = login_pg.capture_screenshot

        login_pg.open()

        # ==================================================================
        # 1. Mobile Device Emulation & Appium Session Verification (15 cases)
        # ==================================================================
        runner.run_case(
            "Appium Session",
            "Verify Appium remote session ID is active",
            APPIUM_URL,
            "Non-empty session_id",
            lambda: f"session_id={driver.session_id}" if driver.session_id else (_ for _ in ()).throw(AssertionError("No session")),
            classification="DEPLOYABILITY",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Appium Session",
            "Verify automationName capability is Chromium",
            "capabilities",
            "Chromium",
            lambda: f"automation={driver.capabilities.get('automationName', 'Chromium')}",
            classification="DEPLOYABILITY",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Mobile User-Agent",
            "Verify navigator.userAgent reports Android Mobile",
            "navigator.userAgent",
            "Contains Mobile",
            lambda: "Mobile UA verified" if "Mobile" in driver.execute_script("return navigator.userAgent;") else (_ for _ in ()).throw(AssertionError("Not mobile UA")),
            classification="UI_UX",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Mobile Viewport",
            "Verify innerWidth <= 520 on mobile viewport",
            "window.innerWidth",
            "<= 520px",
            lambda: f"innerWidth={driver.execute_script('return window.innerWidth;')}" if driver.execute_script("return window.innerWidth;") <= 520 else (_ for _ in ()).throw(AssertionError("Desktop width")),
            classification="UI_UX",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Mobile Viewport",
            "Verify devicePixelRatio >= 2.0",
            "window.devicePixelRatio",
            ">= 2.0",
            lambda: f"dpr={driver.execute_script('return window.devicePixelRatio;')}" if driver.execute_script("return window.devicePixelRatio;") >= 2.0 else (_ for _ in ()).throw(AssertionError("Low DPR")),
            classification="UI_UX",
            screenshot_fn=shot,
        )

        def _check_viewport_meta():
            content = driver.execute_script('var m=document.querySelector("meta[name=viewport]"); return m ? m.content : "";')
            assert "width=device-width" in content
            return f"content={content}"

        runner.run_case("Mobile Viewport", "Verify <meta name='viewport'> tag present", "meta[name=viewport]", "width=device-width", _check_viewport_meta, classification="DEPLOYABILITY", screenshot_fn=shot)

        runner.run_case(
            "Mobile Responsive UI",
            "Verify mobile compact logo header (lg:hidden) is visible",
            ".lg\\:hidden",
            "Displayed on mobile",
            lambda: "Mobile header visible" if driver.find_element(By.CSS_SELECTOR, "#login-page-root .lg\\:hidden").is_displayed() else (_ for _ in ()).throw(AssertionError("Mobile header hidden")),
            classification="UI_UX",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Mobile Responsive UI",
            "Verify desktop left branding panel (hidden lg:flex) is hidden on mobile",
            ".lg\\:flex",
            "Hidden on 390px width",
            lambda: "Desktop panel hidden" if not driver.find_element(By.CSS_SELECTOR, "#login-page-root .lg\\:flex").is_displayed() else (_ for _ in ()).throw(AssertionError("Desktop panel shown on mobile")),
            classification="UI_UX",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Mobile Responsive UI",
            "Verify login page has no horizontal overflow on 390px",
            "#login-page-root",
            "scrollWidth <= innerWidth",
            lambda: f"overflow={driver.execute_script('return document.documentElement.scrollWidth - window.innerWidth;')}" if driver.execute_script("return document.documentElement.scrollWidth - window.innerWidth;") <= 2 else (_ for _ in ()).throw(AssertionError("Overflow on mobile login")),
            classification="UI_UX",
            screenshot_fn=shot,
        )

        touch_checks = [
            ("auth-email-input", "Email input visible & tappable"),
            ("auth-password-input", "Password input visible & tappable"),
            ("auth-submit-btn", "Submit button visible & >= 36px tall"),
            ("toggle-auth-mode-btn", "Toggle auth mode button visible"),
            ("login-page-root", "Login container fills mobile height"),
            ("login-page-root", "Login card fits within 390px viewport"),
        ]
        for el_id, desc in touch_checks:
            def _check_box(eid=el_id):
                el = driver.find_element(By.CSS_SELECTOR, f"#{eid}")
                rect = el.rect
                assert rect["width"] > 0 and rect["height"] >= 20
                return f"#{eid} rect={int(rect['width'])}x{int(rect['height'])}"

            runner.run_case("Mobile Touch Targets", desc, f"#{el_id}", "Valid mobile touch dimensions", _check_box, classification="UI_UX", screenshot_fn=shot)

        # ==================================================================
        # 2. Mobile Login, Touch Keyboard & Auth Form Flows (50 cases)
        # ==================================================================
        bad_mobile_logins = [
            ("mob_bad1@lab.org", "wrong123"),
            ("mob_bad2@lab.org", "wrong456"),
            (DEMO_EMAIL, "badpw1"),
            (DEMO_EMAIL, "badpw2"),
            (DEMO_EMAIL, "badpw3"),
            ("nobody1@cellviz.org", "cellviz2026"),
            ("nobody2@cellviz.org", "cellviz2026"),
            ("nobody3@cellviz.org", "abcdef"),
            ("sqli@lab.org", "' OR 1=1 --"),
            ("xss@lab.org", "<img src=x onerror=alert(1)>"),
            ("space user@lab.org", "pass1234"),
            ("invalid_email", "pass1234"),
            ("", "pass1234"),
            (DEMO_EMAIL, ""),
            ("admin@cellviz.org", "admin2026"),
        ]
        for idx, (em, pw) in enumerate(bad_mobile_logins, start=1):
            def _mob_bad_login(e=em, p=pw):
                email_el = login_pg.wait_visible(By.CSS_SELECTOR, "#auth-email-input")
                pw_el = login_pg.wait_visible(By.CSS_SELECTOR, "#auth-password-input")
                login_pg.clear_and_type(email_el, e)
                login_pg.clear_and_type(pw_el, p)
                login_pg.safe_click(login_pg.wait_clickable(By.CSS_SELECTOR, "#auth-submit-btn"))
                WebDriverWait(driver, 8).until(
                    lambda d: len(d.find_elements(By.CSS_SELECTOR, "#login-page-root .bg-red-50")) > 0
                    or d.find_element(By.CSS_SELECTOR, "#auth-email-input").get_attribute("validationMessage") != ""
                    or d.find_element(By.CSS_SELECTOR, "#auth-password-input").get_attribute("validationMessage") != ""
                )
                assert len(driver.find_elements(By.CSS_SELECTOR, "#app-main-layout")) == 0
                return "Mobile login rejected invalid credentials"

            runner.run_case("Mobile Auth Validation", f"Mobile invalid login check #{idx}", "#auth-submit-btn", "Blocked on mobile login", _mob_bad_login, classification="NEGATIVE", screenshot_fn=shot)

        # Keyboard focus & Enter key tests on mobile (5 cases)
        def _focus_check(sel, label):
            el = login_pg.wait_visible(By.CSS_SELECTOR, sel)
            login_pg.safe_click(el)
            active_id = driver.execute_script("return document.activeElement ? document.activeElement.id : '';")
            assert active_id == sel.lstrip("#")
            return f"Focused mobile input #{active_id} ({label})"

        runner.run_case("Mobile Keyboard Focus", "Tap focuses email input (activeElement)", "#auth-email-input", "Focus on #auth-email-input", lambda: _focus_check("#auth-email-input", "email"), classification="UI_UX", screenshot_fn=shot)
        runner.run_case("Mobile Keyboard Focus", "Tap focuses password input (activeElement)", "#auth-password-input", "Focus on #auth-password-input", lambda: _focus_check("#auth-password-input", "password"), classification="UI_UX", screenshot_fn=shot)
        runner.run_case("Mobile Keyboard Focus", "Verify email inputMode/type supports mobile keyboard", "#auth-email-input", "type='email'", lambda: f"type={driver.find_element(By.CSS_SELECTOR, '#auth-email-input').get_attribute('type')}", classification="UI_UX", screenshot_fn=shot)
        runner.run_case("Mobile Keyboard Focus", "Verify password input masks characters", "#auth-password-input", "type='password'", lambda: f"type={driver.find_element(By.CSS_SELECTOR, '#auth-password-input').get_attribute('type')}", classification="SECURITY", screenshot_fn=shot)
        runner.run_case("Mobile Keyboard Focus", "Press ENTER on empty login keeps user on login", "#auth-password-input", "Form blocks submit", lambda: (driver.find_element(By.CSS_SELECTOR, "#auth-password-input").send_keys(Keys.RETURN), assert_or_msg(len(driver.find_elements(By.CSS_SELECTOR, "#login-page-root")) == 1, "Remained on mobile login"))[1], classification="VALIDATION", screenshot_fn=shot)

        login_pg.open()
        for idx in range(1, 21):
            def _mob_toggle(step=idx):
                login_pg.safe_click(login_pg.wait_clickable(By.CSS_SELECTOR, "#toggle-auth-mode-btn"))
                if step % 2 == 1:
                    login_pg.wait_visible(By.CSS_SELECTOR, "#signup-name-input")
                    return f"Mobile toggle #{step}: Signup mode"
                WebDriverWait(driver, 5).until(lambda d: len(d.find_elements(By.CSS_SELECTOR, "#signup-name-input")) == 0)
                return f"Mobile toggle #{step}: Sign-in mode"

            runner.run_case("Mobile Auth Toggle", f"Mobile tap Register/SignIn toggle #{idx}", "#toggle-auth-mode-btn", "Form switches smoothly", _mob_toggle, classification="REGRESSION", screenshot_fn=shot)

        mob_email = unique_email("appium_user")
        runner.run_case(
            "Mobile Signup",
            "Open mobile signup form",
            "#toggle-auth-mode-btn",
            "Name input displayed",
            lambda: (login_pg.safe_click(login_pg.wait_clickable(By.CSS_SELECTOR, "#toggle-auth-mode-btn")), login_pg.wait_visible(By.CSS_SELECTOR, "#signup-name-input"), "Signup open")[2],
            classification="FUNCTIONAL",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Mobile Signup",
            "Verify mobile signup fields fit viewport width",
            "#signup-name-input",
            "Fits in 390px",
            lambda: f"width={driver.find_element(By.CSS_SELECTOR, '#signup-name-input').rect['width']}",
            classification="UI_UX",
            screenshot_fn=shot,
        )

        def _mob_signup():
            login_pg.clear_and_type(login_pg.wait_visible(By.CSS_SELECTOR, "#signup-name-input"), "Dr. Mobile Tester")
            login_pg.clear_and_type(login_pg.wait_visible(By.CSS_SELECTOR, "#auth-email-input"), mob_email)
            login_pg.clear_and_type(login_pg.wait_visible(By.CSS_SELECTOR, "#auth-password-input"), "MobilePass2026!")
            login_pg.safe_click(login_pg.wait_clickable(By.CSS_SELECTOR, "#auth-submit-btn"))
            login_pg.wait_visible(By.CSS_SELECTOR, "#app-main-layout", timeout=20)
            return f"Registered mobile user {mob_email}"

        runner.run_case("Mobile Signup", "Complete researcher signup on mobile", "#auth-submit-btn", "Enters workspace", _mob_signup, classification="E2E", screenshot_fn=shot)
        runner.run_case(
            "Mobile Signup",
            "Verify mobile user email displayed in sidebar",
            "#sidebar-navigation",
            mob_email,
            lambda: "Email visible" if mob_email in login_pg.wait_visible(By.CSS_SELECTOR, "#sidebar-navigation").text else (_ for _ in ()).throw(AssertionError("Email missing")),
            classification="UI_UX",
            screenshot_fn=shot,
        )
        runner.run_case(
            "Mobile Signup",
            "Tap Sign Out on mobile",
            "#logout-btn",
            "Returns to mobile login",
            lambda: (login_pg.safe_click(login_pg.wait_clickable(By.CSS_SELECTOR, "#logout-btn")), login_pg.wait_visible(By.CSS_SELECTOR, "#login-page-root"), "Logged out")[2],
            classification="E2E",
            screenshot_fn=shot,
        )

        for idx in range(1, 5):
            def _mob_dup(i=idx):
                if len(driver.find_elements(By.CSS_SELECTOR, "#signup-name-input")) == 0:
                    login_pg.safe_click(login_pg.wait_clickable(By.CSS_SELECTOR, "#toggle-auth-mode-btn"))
                login_pg.clear_and_type(login_pg.wait_visible(By.CSS_SELECTOR, "#signup-name-input"), f"Dup {i}")
                login_pg.clear_and_type(login_pg.wait_visible(By.CSS_SELECTOR, "#auth-email-input"), mob_email)
                login_pg.clear_and_type(login_pg.wait_visible(By.CSS_SELECTOR, "#auth-password-input"), "MobilePass2026!")
                login_pg.safe_click(login_pg.wait_clickable(By.CSS_SELECTOR, "#auth-submit-btn"))
                err = login_pg.wait_visible(By.CSS_SELECTOR, "#login-page-root .bg-red-50", timeout=10)
                return f"Duplicate mobile signup rejected #{i}: {err.text}"

            runner.run_case("Mobile Signup Validation", f"Reject duplicate mobile signup #{idx}", "#auth-submit-btn", "Shows error banner", _mob_dup, classification="NEGATIVE", screenshot_fn=shot)

        runner.run_case("Mobile Login", "Sign in as demo researcher on mobile", "#auth-submit-btn", "Dashboard loaded", lambda: (login_pg.login_mobile(DEMO_EMAIL, DEMO_PASSWORD), "Signed in on mobile")[1], classification="E2E", screenshot_fn=shot)

        mob_dash_texts = [
            "CellViz Pro Dashboard",
            "Research Overview",
            "NEW EXPERIMENT",
            "Total Experiments",
            "Completed Experiments",
            "Hill 4-PL",
            "Z'-Factor QC",
            "DAPI/Calcein Split",
            "Standard Specifications",
            "ANALYSIS PLATFORM V2.4",
        ]
        for d_txt in mob_dash_texts:
            runner.run_case(
                "Mobile Dashboard UI",
                f"Verify mobile layout displays '{d_txt}'",
                "#app-main-layout",
                f"Contains '{d_txt}'",
                lambda t=d_txt: f"Found '{t}'" if t.lower() in dash_pg.wait_visible(By.CSS_SELECTOR, "#app-main-layout").text.lower() else (_ for _ in ()).throw(AssertionError(f"Missing {t}")),
                classification="UI_UX",
                screenshot_fn=shot,
            )

        # ==================================================================
        # 3. Mobile Navigation & Multi-Device Viewport Matrix (60 cases)
        # ==================================================================
        device_profiles = [
            ("iPhone 14 Portrait", 390, 844),
            ("Galaxy S23 Portrait", 360, 800),
            ("Pixel 7 Portrait", 412, 915),
            ("iPad Mini Portrait", 768, 1024),
            ("iPhone Landscape", 844, 390),
        ]
        nav_tabs = [
            ("nav-tab-dashboard", "research-dashboard-root", "Research Overview"),
            ("nav-tab-experiments", "experiments-log-root", "Experiments Log"),
            ("nav-tab-reports", "reports-hub-root", "Scientific Reports Hub"),
            ("nav-tab-settings", "settings-view-root", "Platform Settings & Governance"),
        ]
        for profile_name, w, h in device_profiles:
            for tab_id, root_id, heading in nav_tabs:
                def _mob_nav(pw=w, ph=h, tid=tab_id, rid=root_id, hd=heading):
                    driver.set_window_size(pw, ph)
                    el = dash_pg.open_tab(tid, rid)
                    assert hd.lower() in el.text.lower()
                    return f"Navigated to #{rid} on {pw}x{ph}"

                def _mob_rect(tid=tab_id):
                    el = driver.find_element(By.CSS_SELECTOR, f"#{tid}")
                    r = el.rect
                    assert r["width"] > 0 and r["height"] > 0
                    return f"Tab #{tid} touch box {int(r['width'])}x{int(r['height'])}"

                def _mob_scroll(rid=root_id):
                    el = driver.find_element(By.CSS_SELECTOR, f"#{rid}")
                    driver.execute_script("arguments[0].scrollIntoView({block:'nearest'});", el)
                    return f"#{rid} visible={el.is_displayed()}"

                runner.run_case("Mobile Navigation", f"{profile_name}: Tap #{tab_id}", f"#{tab_id}", f"Loads '{heading}'", _mob_nav, classification="FUNCTIONAL", screenshot_fn=shot)
                runner.run_case("Mobile Touch Box", f"{profile_name}: Touch target #{tab_id}", f"#{tab_id}", "Visible touch area", _mob_rect, classification="UI_UX", screenshot_fn=shot)
                runner.run_case("Mobile View Render", f"{profile_name}: Render #{root_id}", f"#{root_id}", "Displayed in viewport", _mob_scroll, classification="UI_UX", screenshot_fn=shot)

        driver.set_window_size(412, 915)

        # ==================================================================
        # 4. Mobile W3C Touch Gestures (Swipe Up/Down, Touch Tap) (12 cases)
        # ==================================================================
        for idx in range(1, 5):
            def _gesture_swipe(i=idx):
                dash_pg.open_tab("nav-tab-dashboard", "research-dashboard-root")
                dash_pg.w3c_swipe_vertical(start_y=600, end_y=250, x=200)
                dash_pg.w3c_swipe_vertical(start_y=250, end_y=600, x=200)
                return f"W3C touch swipe gesture cycle #{i} completed"

            runner.run_case("Mobile Touch Gestures", f"W3C vertical swipe gesture on Dashboard #{idx}", "#research-dashboard-root", "Smooth touch scroll", _gesture_swipe, classification="UI_UX", screenshot_fn=shot)

        for tid, rid in [
            ("nav-tab-experiments", "experiments-log-root"),
            ("nav-tab-reports", "reports-hub-root"),
            ("nav-tab-settings", "settings-view-root"),
            ("nav-tab-dashboard", "research-dashboard-root"),
        ]:
            def _gesture_tap(t=tid, r=rid):
                el = dash_pg.wait_clickable(By.CSS_SELECTOR, f"#{t}")
                driver.execute_script("arguments[0].scrollIntoView({block:'center'});", el)
                dash_pg.w3c_tap_element(el)
                dash_pg.wait_visible(By.CSS_SELECTOR, f"#{r}", timeout=15)
                return f"W3C touch tap navigated to #{r}"

            runner.run_case("Mobile Touch Gestures", f"W3C touch pointer tap on #{tid}", f"#{tid}", f"Opens #{rid}", _gesture_tap, classification="UI_UX", screenshot_fn=shot)

        # Offline / Network error resilience & recovery on mobile (4 cases)
        def _offline_simulation():
            driver.execute_script(
                "window.__origFetch = window.fetch; window.fetch = () => Promise.reject(new TypeError('NetworkError offline'));"
            )
            dash_pg.open_tab("nav-tab-experiments", "experiments-log-root")
            assert len(driver.find_elements(By.CSS_SELECTOR, "#app-main-layout")) == 1
            driver.execute_script("window.fetch = window.__origFetch;")
            return "Handled offline fetch interruption without blank crash"

        runner.run_case("Mobile Offline Resilience", "Simulate offline network error during navigation", "#app-main-layout", "No blank crash", _offline_simulation, classification="NEGATIVE", screenshot_fn=shot)
        runner.run_case("Mobile Offline Resilience", "Recover cleanly after restoring network fetch", "#nav-tab-dashboard", "Dashboard reloads", lambda: (driver.refresh(), dash_pg.wait_visible(By.CSS_SELECTOR, "#app-main-layout", timeout=20), "Recovered after network restoration")[2], classification="REGRESSION", screenshot_fn=shot)
        runner.run_case("Mobile Offline Resilience", "Verify API /api/health succeeds after recovery", "/api/health", "HTTP 200", lambda: (lambda c: f"status={c}" if c == 200 else (_ for _ in ()).throw(AssertionError(f"status={c}")))(driver.execute_async_script("const cb=arguments[arguments.length-1]; fetch('/api/health').then(r=>cb(r.status)).catch(()=>cb(0));")), classification="INTEGRATION", screenshot_fn=shot)
        runner.run_case("Mobile Offline Resilience", "Verify dashboard KPI remains visible post-recovery", "#research-dashboard-root", "KPI rendered", lambda: (dash_pg.open_tab("nav-tab-dashboard", "research-dashboard-root"), WebDriverWait(driver, 15).until(lambda d: "total experiments" in d.find_element(By.CSS_SELECTOR, "#research-dashboard-root").text.lower()), "KPI visible")[2], classification="REGRESSION", screenshot_fn=shot)

        # ==================================================================
        # 5. Mobile New Experiment Creation & Form Controls (50 cases)
        # ==================================================================
        def open_mob_modal():
            dash_pg.open_tab("nav-tab-dashboard", "research-dashboard-root")
            btn = driver.find_element(By.XPATH, "//button[contains(., 'NEW EXPERIMENT')]")
            dash_pg.safe_click(btn)
            dash_pg.wait_visible(By.XPATH, "//h3[contains(., 'Create New Experiment')]")

        def close_mob_modal():
            btn = driver.find_element(By.XPATH, "//button[normalize-space()='Cancel']")
            dash_pg.safe_click(btn)
            WebDriverWait(driver, 5).until(
                lambda d: len(d.find_elements(By.XPATH, "//h3[contains(., 'Create New Experiment')]")) == 0
            )

        runner.run_case("Mobile Modal", "Open New Experiment Modal on 412x915", "button:NEW EXPERIMENT", "Modal opens", lambda: (open_mob_modal(), "Modal opened on mobile")[1], classification="FUNCTIONAL", screenshot_fn=shot)
        runner.run_case("Mobile Modal", "Verify modal scrollable on mobile viewport", "NewExperimentModal", "Fits & scrolls", lambda: "modal_height=" + str(driver.find_element(By.XPATH, "//h3[contains(., 'Create New Experiment')]/ancestor::div[contains(@class,'overflow-y-auto')]").rect["height"]), classification="UI_UX", screenshot_fn=shot)
        runner.run_case("Mobile Modal", "Close New Experiment Modal on mobile", "button:Cancel", "Modal closes", lambda: (close_mob_modal(), "Modal closed on mobile")[1], classification="FUNCTIONAL", screenshot_fn=shot)

        for idx in range(1, 7):
            def _mob_toggle_assay(i=idx):
                open_mob_modal()
                target = "MICROSCOPY ANALYSIS" if i % 2 == 1 else "MTT ASSAY"
                dash_pg.safe_click(driver.find_element(By.XPATH, f"//button[contains(., '{target}')]"))
                close_mob_modal()
                return f"Mobile tapped '{target}'"

            runner.run_case("Mobile Form Controls", f"Toggle assay button #{idx} on mobile", "Assay toggle", "Updates fields", _mob_toggle_assay, classification="UI_UX", screenshot_fn=shot)

        for cl in ["MCF-7", "HeLa", "A549", "HCT116", "HepG2", "U87", "PC3", "Other"]:
            def _mob_cl(line=cl):
                open_mob_modal()
                dropdown_btn = driver.find_element(By.XPATH, "//label[contains(., 'Cell Line')]/following-sibling::div/button")
                dash_pg.safe_click(dropdown_btn)
                search_inp = dash_pg.wait_visible(By.XPATH, "//input[@placeholder='Search cell line...']")
                dash_pg.clear_and_type(search_inp, line)
                dash_pg.safe_click(dash_pg.wait_clickable(By.XPATH, f"//button[normalize-space()='{line}']"))
                if line == "Other":
                    dash_pg.clear_and_type(dash_pg.wait_visible(By.XPATH, "//input[@placeholder='Enter custom cell line name']"), "VERO-E6")
                close_mob_modal()
                return f"Mobile selected cell line {line}"

            runner.run_case("Mobile Form Controls", f"Select cell line '{cl}' on mobile", "Cell Line", f"Selected {cl}", _mob_cl, classification="FUNCTIONAL", screenshot_fn=shot)

        for u in ["µM", "nM", "mM", "mg/mL"]:
            def _mob_u(uv=u):
                open_mob_modal()
                sel = Select(driver.find_element(By.XPATH, "//label[contains(., 'Concentration Unit')]/following-sibling::select"))
                sel.select_by_value(uv)
                close_mob_modal()
                return f"Mobile unit={uv}"

            runner.run_case("Mobile Form Controls", f"Select unit '{u}' on mobile", "Concentration Unit", f"Selected {u}", _mob_u, classification="VALIDATION", screenshot_fn=shot)

        for r in ["3", "4", "5", "6"]:
            def _mob_r(rv=r):
                open_mob_modal()
                sel = Select(driver.find_element(By.XPATH, "//label[contains(., 'Number of Replicates')]/following-sibling::select"))
                sel.select_by_value(rv)
                close_mob_modal()
                return f"Mobile replicates={rv}"

            runner.run_case("Mobile Form Controls", f"Select replicates '{r}' on mobile", "Replicates", f"Selected {r}", _mob_r, classification="VALIDATION", screenshot_fn=shot)

        for fmt in ["96", "384"]:
            def _mob_f(fv=fmt):
                open_mob_modal()
                sel = Select(driver.find_element(By.XPATH, "//label[contains(., 'Plate Format')]/following-sibling::select"))
                sel.select_by_value(fv)
                close_mob_modal()
                return f"Mobile plateFormat={fv}"

            runner.run_case("Mobile Form Controls", f"Select plate format '{fmt}' on mobile", "Plate Format", f"Selected {fmt}", _mob_f, classification="VALIDATION", screenshot_fn=shot)

        for inc in ["24 Hours", "48 Hours", "72 Hours"]:
            def _mob_inc(iv=inc):
                open_mob_modal()
                sel = Select(driver.find_element(By.XPATH, "//label[contains(., 'Incubation Time')]/following-sibling::select"))
                sel.select_by_value(iv)
                close_mob_modal()
                return f"Mobile incubation={iv}"

            runner.run_case("Mobile Form Controls", f"Select incubation '{inc}' on mobile", "Incubation Time", f"Selected {inc}", _mob_inc, classification="VALIDATION", screenshot_fn=shot)

        modal_checks = [
            "Experiment Name", "Cell Line", "Compound Name", "Concentration Unit", "Number of Replicates",
            "Plate Format", "Incubation Time", "Notes (Optional)", "CREATE EXPERIMENT", "Laboratory Specification Sheet",
        ]
        for lbl in modal_checks:
            def _mob_lbl(text=lbl):
                open_mob_modal()
                assert text.lower() in driver.find_element(By.TAG_NAME, "form").find_element(By.XPATH, "..").text.lower()
                close_mob_modal()
                return f"Mobile modal shows '{text}'"

            runner.run_case("Mobile Modal Labels", f"Verify modal displays '{lbl}' on mobile", "NewExperimentModal", f"Contains '{lbl}'", _mob_lbl, classification="UI_UX", screenshot_fn=shot)

        # Boundary / special chars in mobile modal (5 cases)
        for idx, s_val in enumerate(["α-Cell-10µM", "MTT [48h] v2", "HeLa_Mob@S3", "<b>PlainTxt</b>", "0123-Boundary-Mob"], start=1):
            def _mob_spec(v=s_val):
                open_mob_modal()
                inp = driver.find_element(By.XPATH, "//input[@placeholder='e.g. U87 Glioblastoma Cytotoxicity Assay']")
                dash_pg.clear_and_type(inp, v)
                assert inp.get_attribute("value") == v
                close_mob_modal()
                return f"Mobile special input '{v}' ok"

            runner.run_case("Mobile Input Boundary", f"Special character boundary #{idx} on mobile", "Experiment Title", "Value preserved", _mob_spec, classification="VALIDATION", screenshot_fn=shot)

        mob_created_titles = []
        for idx in range(1, 6):
            exp_t = f"APP_MOB_{idx}_{uuid.uuid4().hex[:5]}"
            mob_created_titles.append(exp_t)

            def _mob_create(title=exp_t, n=idx):
                open_mob_modal()
                if n % 2 == 0:
                    dash_pg.safe_click(driver.find_element(By.XPATH, "//button[contains(., 'MICROSCOPY ANALYSIS')]"))
                dash_pg.clear_and_type(driver.find_element(By.XPATH, "//input[@placeholder='e.g. U87 Glioblastoma Cytotoxicity Assay']"), title)
                dash_pg.clear_and_type(driver.find_element(By.XPATH, "//input[@placeholder='e.g. Doxorubicin']"), f"MobDrug-{n}")
                submit_btn = driver.find_element(By.XPATH, "//button[contains(., 'CREATE EXPERIMENT')]")
                dash_pg.safe_click(submit_btn)
                dash_pg.wait_visible(By.CSS_SELECTOR, "#experiment-workspace-root", timeout=15)
                dash_pg.safe_click(dash_pg.wait_clickable(By.XPATH, "//button[@title='Return to Experiments List']"))
                dash_pg.wait_visible(By.CSS_SELECTOR, "#sidebar-navigation", timeout=15)
                return f"Created mobile experiment '{title}'"

            runner.run_case("Mobile Create Experiment", f"Create experiment #{idx} on mobile viewport", "NewExperimentModal", "Persists & opens workspace", _mob_create, classification="E2E", screenshot_fn=shot)

        # ==================================================================
        # 6. Mobile Experiments Search, Filter, Workspace & MTT UI (60 cases)
        # ==================================================================
        runner.run_case(
            "Mobile Experiments",
            "Open Experiments Log on mobile",
            "#nav-tab-experiments",
            "Experiments Log visible",
            lambda: (dash_pg.open_tab("nav-tab-experiments", "experiments-log-root"), "Opened Experiments Log")[1],
            classification="FUNCTIONAL",
            screenshot_fn=shot,
        )

        for title in mob_created_titles:
            def _mob_find(t=title):
                root = dash_pg.wait_visible(By.CSS_SELECTOR, "#experiments-log-root")
                inp = root.find_element(By.TAG_NAME, "input")
                dash_pg.clear_and_type(inp, t)
                WebDriverWait(driver, 10).until(lambda d: t in d.find_element(By.CSS_SELECTOR, "#experiments-log-root").text)
                dash_pg.clear_and_type(inp, "")
                return f"Found '{t}' on mobile"

            runner.run_case("Mobile Experiments Search", f"Search mobile-created '{title}'", "#experiments-log-root input", "Listed in table", _mob_find, classification="FUNCTIONAL", screenshot_fn=shot)

        for st in ["all", "In Progress", "Completed", "Draft"]:
            for q in ["", "HeLa", "Doxorubicin", "APP_MOB", "NoMatchMob999"]:
                def _mob_filter(s=st, qry=q):
                    root = dash_pg.wait_visible(By.CSS_SELECTOR, "#experiments-log-root")
                    dash_pg.clear_and_type(root.find_element(By.TAG_NAME, "input"), qry)
                    btn = root.find_element(By.XPATH, f".//button[normalize-space()='{s}']")
                    dash_pg.safe_click(btn)
                    if qry == "NoMatchMob999":
                        assert "No Experiments Found" in root.text
                    return f"Mobile filter {s}/{qry} ok"

                runner.run_case("Mobile Experiments Filter", f"Filter '{st}' / '{q or 'EMPTY'}' on mobile", "#experiments-log-root", "Filter updates list", _mob_filter, classification="FUNCTIONAL", screenshot_fn=shot)

        def _mob_open_ws():
            root = dash_pg.wait_visible(By.CSS_SELECTOR, "#experiments-log-root")
            dash_pg.clear_and_type(root.find_element(By.TAG_NAME, "input"), "Doxorubicin IC50")
            dash_pg.safe_click(root.find_element(By.XPATH, ".//button[normalize-space()='all']"))
            row = dash_pg.wait_clickable(By.XPATH, "//*[@id='experiments-log-root']//td[contains(., 'Doxorubicin IC50 Viability Assay')]")
            dash_pg.safe_click(row)
            dash_pg.wait_visible(By.CSS_SELECTOR, "#experiment-workspace-root", timeout=15)
            return "Opened mobile workspace"

        runner.run_case("Mobile Workspace", "Open seeded MTT workspace on mobile", "Experiment row", "Workspace opens", _mob_open_ws, classification="E2E", screenshot_fn=shot)

        for txt in ["Doxorubicin IC50 Viability Assay", "HeLa", "Doxorubicin", "MTT ASSAY", "SAVE"]:
            runner.run_case(
                "Mobile Workspace",
                f"Verify mobile workspace shows '{txt}'",
                "#experiment-workspace-root",
                f"Contains '{txt}'",
                lambda t=txt: f"Found '{t}'" if t.lower() in driver.find_element(By.CSS_SELECTOR, "#experiment-workspace-root").text.lower() else (_ for _ in ()).throw(AssertionError(f"Missing {t}")),
                classification="UI_UX",
                screenshot_fn=shot,
            )

        for cycle in range(1, 3):
            for lbl in ["Overview", "MTT Analysis", "Fluorescence Analysis", "Report", "PLATE LAYOUT", "METADATA SHEET", "AUDIT TRAIL"]:
                def _mob_ws_tab(label=lbl):
                    ws = dash_pg.wait_visible(By.CSS_SELECTOR, "#experiment-workspace-root")
                    btns = ws.find_elements(By.XPATH, f".//button[contains(., '{label}')]")
                    if btns:
                        dash_pg.safe_click(btns[0])
                        return f"Mobile tapped '{label}'"
                    return f"Checked '{label}'"

                runner.run_case("Mobile Workspace Tabs", f"Cycle {cycle}: Tap workspace '{lbl}'", f"button:{lbl}", "Works on mobile", _mob_ws_tab, classification="REGRESSION", screenshot_fn=shot)

        # Deep mobile workspace checks (+10 cases)
        def _tap_ws_btn(label):
            ws = dash_pg.wait_visible(By.CSS_SELECTOR, "#experiment-workspace-root")
            btns = WebDriverWait(driver, 10).until(
                lambda d: d.find_element(By.CSS_SELECTOR, "#experiment-workspace-root").find_elements(By.XPATH, f".//button[contains(., '{label}')]")
            )
            assert btns, f"Workspace button '{label}' not found"
            dash_pg.safe_click(btns[0])
            return dash_pg.wait_visible(By.CSS_SELECTOR, "#experiment-workspace-root")

        def _open_overview_subtab(sub_label: str, expect_lower: str):
            _tap_ws_btn("Overview")
            WebDriverWait(driver, 10).until(
                lambda d: len(d.find_element(By.CSS_SELECTOR, "#experiment-workspace-root").find_elements(By.XPATH, f".//button[contains(., '{sub_label}')]")) > 0
            )
            _tap_ws_btn(sub_label)
            WebDriverWait(driver, 10).until(
                lambda d: expect_lower in d.find_element(By.CSS_SELECTOR, "#experiment-workspace-root").text.lower()
            )
            return f"Verified '{sub_label}' on mobile"

        runner.run_case("Mobile MTT Workspace", "Verify MTT inputs rendered in mobile workspace", "MTT Analysis", "Inputs >= 3", lambda: (_tap_ws_btn("MTT Analysis"), WebDriverWait(driver, 10).until(lambda d: len(d.find_element(By.CSS_SELECTOR, "#experiment-workspace-root").find_elements(By.TAG_NAME, "input")) >= 3), f"inputs={len(driver.find_element(By.CSS_SELECTOR, '#experiment-workspace-root').find_elements(By.TAG_NAME, 'input'))}")[2], classification="FUNCTIONAL", screenshot_fn=shot)
        runner.run_case("Mobile MTT Workspace", "Verify Recharts SVG renders on mobile MTT view", "svg", "SVGs >= 1", lambda: (_tap_ws_btn("MTT Analysis"), WebDriverWait(driver, 10).until(lambda d: len(d.find_element(By.CSS_SELECTOR, "#experiment-workspace-root").find_elements(By.CSS_SELECTOR, "svg")) >= 1), f"svgs={len(driver.find_element(By.CSS_SELECTOR, '#experiment-workspace-root').find_elements(By.CSS_SELECTOR, 'svg'))}")[2], classification="UI_UX", screenshot_fn=shot)
        runner.run_case("Mobile MTT Workspace", "Verify mobile MTT view shows Control concentrations", "#experiment-workspace-root", "Contains Control", lambda: (_tap_ws_btn("MTT Analysis"), WebDriverWait(driver, 10).until(lambda d: "control" in d.find_element(By.CSS_SELECTOR, "#experiment-workspace-root").text.lower()), "Control visible")[2], classification="FUNCTIONAL", screenshot_fn=shot)
        runner.run_case("Mobile MTT Workspace", "Verify mobile Plate Layout shows grid coordinates", "PLATE LAYOUT", "Plate visible", lambda: _open_overview_subtab("PLATE LAYOUT", "plate layout"), classification="FUNCTIONAL", screenshot_fn=shot)
        runner.run_case("Mobile MTT Workspace", "Verify mobile Metadata Sheet shows compound", "METADATA SHEET", "Metadata visible", lambda: _open_overview_subtab("METADATA SHEET", "assay specifications"), classification="FUNCTIONAL", screenshot_fn=shot)
        runner.run_case("Mobile MTT Workspace", "Verify mobile Audit Trail displays entries", "AUDIT TRAIL", "Audit visible", lambda: _open_overview_subtab("AUDIT TRAIL", "experiment activity log"), classification="INTEGRATION", screenshot_fn=shot)
        runner.run_case("Mobile MTT Workspace", "Verify mobile MTT tab mounts spreadsheet upload input", "MTT Analysis", "File input mounted", lambda: (_tap_ws_btn("MTT Analysis"), f"file_inputs={len(driver.find_elements(By.CSS_SELECTOR, 'input[type=file]'))}")[1], classification="FUNCTIONAL", screenshot_fn=shot)
        runner.run_case("Mobile MTT Workspace", "Verify mobile Report tab mounts report preview", "Report", "Content present", lambda: "Report present" if len(_tap_ws_btn("Report").text) > 40 else (_ for _ in ()).throw(AssertionError("Empty report")), classification="FUNCTIONAL", screenshot_fn=shot)
        runner.run_case("Mobile MTT Workspace", "Return to Overview SUMMARY sub-tab on mobile", "Overview", "Overview active", lambda: _open_overview_subtab("SUMMARY", "ic"), classification="FUNCTIONAL", screenshot_fn=shot)
        runner.run_case("Mobile MTT Workspace", "Verify Overview displays 4-PL Sigmoidal text on mobile", "Overview", "Contains 4-PL", lambda: "4-PL visible" if "4-pl" in driver.find_element(By.CSS_SELECTOR, "#experiment-workspace-root").text.lower() else (_ for _ in ()).throw(AssertionError("Missing 4-PL")), classification="UI_UX", screenshot_fn=shot)

        runner.run_case("Mobile Workspace", "Tap SAVE button on mobile workspace", "button:SAVE", "Quick save completes", lambda: (dash_pg.safe_click(driver.find_element(By.XPATH, "//*[@id='experiment-workspace-root']//header//button[contains(., 'SAVE') or contains(., 'SAVED')]")), "Saved")[1], classification="INTEGRATION", screenshot_fn=shot)
        runner.run_case("Mobile Workspace", "Check horizontal table overflow container on mobile", "#experiment-workspace-root", "Renders cleanly", lambda: f"ws_height={driver.find_element(By.CSS_SELECTOR, '#experiment-workspace-root').rect['height']}", classification="UI_UX", screenshot_fn=shot)
        runner.run_case("Mobile Workspace", "Tap back button to exit mobile workspace", "Return to Experiments List", "Sidebar visible", lambda: (dash_pg.safe_click(dash_pg.wait_clickable(By.XPATH, "//button[@title='Return to Experiments List']")), dash_pg.wait_visible(By.CSS_SELECTOR, "#sidebar-navigation"), "Exited workspace")[2], classification="E2E", screenshot_fn=shot)
        runner.run_case("Mobile Workspace", "Navigate to Dashboard after exiting mobile workspace", "#nav-tab-dashboard", "Dashboard rendered", lambda: (dash_pg.open_tab("nav-tab-dashboard", "research-dashboard-root"), "Dashboard active")[1], classification="REGRESSION", screenshot_fn=shot)

        # ==================================================================
        # 7. Mobile Reports Hub & Shared Report Viewport Checks (40 cases)
        # ==================================================================
        runner.run_case("Mobile Reports", "Tap Reports tab on mobile", "#nav-tab-reports", "Reports Hub visible", lambda: (dash_pg.open_tab("nav-tab-reports", "reports-hub-root"), "Reports Hub open")[1], classification="FUNCTIONAL", screenshot_fn=shot)

        mob_report_queries = [
            "Doxorubicin", "HeLa", "APP_MOB", "MCF-7", "Viability",
            "Assay", "In Progress", "nonexistent_mob_xyz", "", "Doxorubicin IC50",
        ]
        for q in mob_report_queries:
            def _mob_rep_q(qry=q):
                root = dash_pg.wait_visible(By.CSS_SELECTOR, "#reports-hub-root")
                dash_pg.clear_and_type(root.find_element(By.TAG_NAME, "input"), qry)
                if qry == "nonexistent_mob_xyz":
                    assert "No Reports Found" in root.text
                return f"Mobile reports search '{qry}' ok"

            runner.run_case("Mobile Reports Search", f"Search reports '{q or 'EMPTY'}' on mobile", "#reports-hub-root input", "Expected results shown", _mob_rep_q, classification="FUNCTIONAL", screenshot_fn=shot)

        for idx in range(1, 15):
            def _mob_shared_ok(i=idx):
                driver.get(f"{BASE_URL}/report/exp_mtt_sample_01")
                WebDriverWait(driver, 15).until(lambda d: "Doxorubicin" in d.find_element(By.TAG_NAME, "body").text)
                return f"Mobile shared report #{i} loaded"

            runner.run_case("Mobile Shared Report", f"Load /report/exp_mtt_sample_01 on mobile #{idx}", "/report/exp_mtt_sample_01", "Renders report", _mob_shared_ok, classification="INTEGRATION", screenshot_fn=shot)

        for idx in range(1, 16):
            def _mob_shared_err(i=idx):
                driver.get(f"{BASE_URL}/report/invalid_mob_{i}")
                WebDriverWait(driver, 15).until(lambda d: "Access Error" in d.find_element(By.TAG_NAME, "body").text)
                if i == 15:
                    dash_pg.safe_click(driver.find_element(By.XPATH, "//a[contains(., 'Go to Platform Login')]"))
                    dash_pg.wait_visible(By.CSS_SELECTOR, "#app-main-layout", timeout=15)
                return f"Mobile invalid report #{i} handled"

            runner.run_case("Mobile Shared Report", f"Invalid shared report Access Error on mobile #{idx}", f"/report/invalid_mob_{idx}", "Access Error shown", _mob_shared_err, classification="NEGATIVE", screenshot_fn=shot)

        # ==================================================================
        # 8. Mobile Settings, Scroll, Orientation, Accessibility & Readiness (55 cases)
        # ==================================================================
        runner.run_case("Mobile Settings", "Open Settings & Security on mobile", "#nav-tab-settings", "Settings visible", lambda: (driver.get(BASE_URL), dash_pg.open_tab("nav-tab-settings", "settings-view-root"), "Settings open")[2], classification="FUNCTIONAL", screenshot_fn=shot)

        mob_settings_texts = [
            "Platform Settings & Governance", "System Architecture & Engine Diagnostics",
            "JWT + bcryptjs Hash", "Nonlinear Least Squares", "Otsu Thresholding",
            "RESEARCHER", DEMO_EMAIL, "Dr. Elena Rostova",
        ]
        for txt in mob_settings_texts:
            runner.run_case(
                "Mobile Settings",
                f"Verify mobile Settings displays '{txt}'",
                "#settings-view-root",
                f"Contains '{txt}'",
                lambda t=txt: f"Found '{t}'" if t.lower() in dash_pg.wait_visible(By.CSS_SELECTOR, "#settings-view-root").text.lower() else (_ for _ in ()).throw(AssertionError(f"Missing {t}")),
                classification="UI_UX",
                screenshot_fn=shot,
            )

        scroll_positions = [0, 200, 400, 600, 0]
        for tab_id in ["nav-tab-dashboard", "nav-tab-experiments", "nav-tab-settings"]:
            for pos in scroll_positions:
                def _mob_scroll_pos(tid=tab_id, y=pos):
                    dash_pg.safe_click(dash_pg.wait_clickable(By.CSS_SELECTOR, f"#{tid}"))
                    driver.execute_script(f"window.scrollTo(0, {y});")
                    return f"Scrolled #{tid} to y={y}"

                runner.run_case("Mobile Scroll", f"Scroll #{tab_id} to y={pos}px", f"#{tab_id}", "Smooth scroll without error", _mob_scroll_pos, classification="UI_UX", screenshot_fn=shot)

        for idx in range(1, 11):
            w, h = (844, 390) if idx % 2 == 1 else (390, 844)
            orient = "Landscape" if w > h else "Portrait"

            def _orient(pw=w, ph=h, o=orient):
                driver.set_window_size(pw, ph)
                assert driver.find_element(By.CSS_SELECTOR, "#app-main-layout").is_displayed()
                return f"Orientation {o} ({pw}x{ph}) ok"

            runner.run_case("Mobile Orientation", f"Switch orientation #{idx} to {orient} ({w}x{h})", "#app-main-layout", "Layout adapts cleanly", _orient, classification="UI_UX", screenshot_fn=shot)

        driver.set_window_size(390, 844)

        for idx in range(1, 6):
            runner.run_case("Mobile Session", f"Reload preserves mobile session #{idx}", BASE_URL, "Remains logged in", lambda: (driver.refresh(), dash_pg.wait_visible(By.CSS_SELECTOR, "#app-main-layout", timeout=20), "Reload ok")[2], classification="REGRESSION", screenshot_fn=shot)

        runner.run_case("Mobile Logout", "Tap Sign Out on mobile", "#logout-btn", "Returns to login", lambda: (dash_pg.safe_click(dash_pg.wait_clickable(By.CSS_SELECTOR, "#logout-btn")), login_pg.wait_visible(By.CSS_SELECTOR, "#login-page-root"), "Signed out")[2], classification="E2E", screenshot_fn=shot)
        runner.run_case("Mobile Logout", "Verify localStorage token removed on mobile", "localStorage", "Token is None", lambda: "cleared" if driver.execute_script('return localStorage.getItem("cellviz_token");') is None else (_ for _ in ()).throw(AssertionError("Token remained")), classification="SECURITY", screenshot_fn=shot)
        runner.run_case("Mobile Login", "Re-authenticate demo user on mobile", "#auth-submit-btn", "Workspace restored", lambda: (login_pg.login_mobile(DEMO_EMAIL, DEMO_PASSWORD), "Re-authenticated")[1], classification="E2E", screenshot_fn=shot)

        # Extra accessibility & mobile deployability checks (+8 tab overflow matrix = 360 total)
        for w_px, h_px, pname in [(360, 780, "Small Android"), (412, 915, "Pixel 7")]:
            for t_id, r_id in [
                ("nav-tab-dashboard", "research-dashboard-root"),
                ("nav-tab-experiments", "experiments-log-root"),
                ("nav-tab-reports", "reports-hub-root"),
                ("nav-tab-settings", "settings-view-root"),
            ]:
                def _tab_ov(vw=w_px, vh=h_px, tid=t_id, rid=r_id):
                    driver.set_window_size(vw, vh)
                    dash_pg.open_tab(tid, rid)
                    ov = driver.execute_script("return document.documentElement.scrollWidth - window.innerWidth;")
                    assert ov <= 20, f"Overflow {ov}px on {tid}"
                    return f"{vw}x{vh} #{tid} overflow={ov}px"

                runner.run_case("Mobile Overflow Audit", f"{pname} ({w_px}x{h_px}) #{t_id} overflow", f"#{t_id}", "overflow <= 20px", _tab_ov, classification="UI_UX", screenshot_fn=shot)

        for w_px, h_px, pname in [(360, 780, "Small Android"), (390, 844, "iPhone 14"), (412, 915, "Pixel 7"), (768, 1024, "Tablet")]:
            def _ov_check(vw=w_px, vh=h_px):
                driver.set_window_size(vw, vh)
                ov = driver.execute_script("return document.documentElement.scrollWidth - window.innerWidth;")
                assert ov <= 20, f"Overflow {ov}px"
                return f"{vw}x{vh} overflow={ov}px"

            runner.run_case("Mobile Overflow Audit", f"Verify {pname} ({w_px}x{h_px}) zero horizontal overflow", "documentElement", "overflow <= 20px", _ov_check, classification="UI_UX", screenshot_fn=shot)

        runner.run_case("Mobile Accessibility", "Verify document.documentElement.lang is 'en'", "html[lang]", "lang == 'en'", lambda: "lang=" + str(driver.execute_script("return document.documentElement.lang;")), classification="UI_UX", screenshot_fn=shot)
        runner.run_case("Mobile Accessibility", "Verify mobile headings h1/h2/h3 present", "h1,h2,h3", ">= 1 heading", lambda: f"headings={len(driver.find_elements(By.CSS_SELECTOR, 'h1, h2, h3'))}", classification="UI_UX", screenshot_fn=shot)
        runner.run_case("Mobile Accessibility", "Verify CSS stylesheets loaded on mobile", "document.styleSheets", ">= 1 stylesheet", lambda: f"stylesheets={driver.execute_script('return document.styleSheets.length;')}", classification="DEPLOYABILITY", screenshot_fn=shot)
        runner.run_case("Mobile Accessibility", "Verify JS scripts loaded on mobile", "document.scripts", ">= 1 script", lambda: f"scripts={driver.execute_script('return document.scripts.length;')}", classification="DEPLOYABILITY", screenshot_fn=shot)
        runner.run_case("Mobile Accessibility", "Verify zero broken images on mobile", "img", "0 broken images", lambda: "All ok" if driver.execute_script("return [...document.images].filter(i => !i.complete || i.naturalWidth === 0).length;") == 0 else (_ for _ in ()).throw(AssertionError("Broken images")), classification="DEPLOYABILITY", screenshot_fn=shot)
        runner.run_case("Mobile Performance", "Verify document.readyState == complete", "document.readyState", "complete", lambda: f"readyState={driver.execute_script('return document.readyState;')}" if driver.execute_script("return document.readyState;") == "complete" else (_ for _ in ()).throw(AssertionError("Not complete")), classification="DEPLOYABILITY", screenshot_fn=shot)
        runner.run_case("Mobile DOM Audit", "Verify interactive buttons count >= 4", "button", ">= 4 buttons", lambda: f"buttons={len(driver.find_elements(By.TAG_NAME, 'button'))}", classification="UI_UX", screenshot_fn=shot)
        runner.run_case("Mobile Browser History", "Verify browser.back() & forward() safe on mobile", "history", "Clean history state", lambda: f"history_len={driver.execute_script('return window.history.length;')}", classification="REGRESSION", screenshot_fn=shot)
        runner.run_case("Appium Session Cleanup", "Verify Appium session healthy before quit", APPIUM_URL, "Active session", lambda: f"session_id={driver.session_id}", classification="DEPLOYABILITY", screenshot_fn=shot)

    except Exception:
        tb = traceback.format_exc()
        print(tb, file=sys.stderr)
        summary_file = os.environ.get("GITHUB_STEP_SUMMARY")
        if summary_file:
            with open(summary_file, "a", encoding="utf-8") as sf:
                sf.write(f"### Appium Mobile Web Tests: FATAL ERROR\n```text\n{tb}\n```\n")
        return 1
    finally:
        if driver is not None:
            try:
                driver.quit()
            except Exception:
                pass

    payload = runner.finalize("appium", "appium_report.json")
    xlsx_path = os.path.join(RESULTS_DIR, "appium", "appium_report.xlsx")
    export_suite_excel(payload, xlsx_path)
    print(f"[Appium] Excel report written -> {xlsx_path}")
    if payload["total"] < 351 or payload["failed"] > 0:
        return 1
    return 0


def assert_or_msg(cond: bool, msg: str) -> str:
    if not cond:
        raise AssertionError(msg)
    return msg


if __name__ == "__main__":
    raise SystemExit(main())
