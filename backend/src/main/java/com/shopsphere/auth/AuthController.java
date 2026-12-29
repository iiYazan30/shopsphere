package com.shopsphere.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Sign up, sign in, and "who am I". Signing out is handled by SecurityConfig at POST /api/auth/logout. */
@RestController
@RequestMapping("/api/auth")
class AuthController {

    record LoginRequest(@NotBlank String email, @NotBlank String password) {
    }

    record CustomerRequest(@NotBlank @Email @Size(max = 190) String email,
                           @NotNull @Size(min = 8, max = 72) String password,
                           @NotBlank @Size(max = 120) String fullName) {
    }

    record MerchantRequest(@NotBlank @Email @Size(max = 190) String email,
                           @NotNull @Size(min = 8, max = 72) String password,
                           @NotBlank @Size(max = 120) String fullName,
                           @NotBlank @Size(max = 120) String businessName,
                           @NotNull @Pattern(regexp = "[A-Z]{2}") String countryCode) {
    }

    record Me(long id, String email, String fullName, String role) {
        static Me of(AppUser user) {
            return new Me(user.id(), user.email(), user.fullName(), user.role().name().toLowerCase());
        }
    }

    private final AuthService auth;
    private final SecurityContextRepository contexts;

    AuthController(AuthService auth, SecurityContextRepository contexts) {
        this.auth = auth;
        this.contexts = contexts;
    }

    @PostMapping("/login")
    Me login(@Valid @RequestBody LoginRequest body, HttpServletRequest request, HttpServletResponse response) {
        return signIn(auth.login(body.email(), body.password(), request.getRemoteAddr()), request, response);
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    Me register(@Valid @RequestBody CustomerRequest body, HttpServletRequest request, HttpServletResponse response) {
        return signIn(auth.registerCustomer(body.email(), body.password(), body.fullName()), request, response);
    }

    @PostMapping("/register-merchant")
    @ResponseStatus(HttpStatus.CREATED)
    Me registerMerchant(@Valid @RequestBody MerchantRequest body, HttpServletRequest request, HttpServletResponse response) {
        return signIn(auth.registerMerchant(body.email(), body.password(), body.fullName(), body.businessName(),
                body.countryCode()), request, response);
    }

    @GetMapping("/me")
    Me me(@AuthenticationPrincipal AppUser user) {
        return Me.of(user);
    }

    private Me signIn(AppUser user, HttpServletRequest request, HttpServletResponse response) {
        // A new session, so an id planted before signing in is worthless afterwards.
        if (request.getSession(false) != null) {
            request.getSession().invalidate();
        }
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                user, null, List.of(new SimpleGrantedAuthority("ROLE_" + user.role()))));
        SecurityContextHolder.setContext(context);
        contexts.saveContext(context, request, response);
        return Me.of(user);
    }
}
