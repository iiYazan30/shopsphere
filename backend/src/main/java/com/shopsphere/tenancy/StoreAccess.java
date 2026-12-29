package com.shopsphere.tenancy;

import com.shopsphere.auth.AppUser;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.List;
import java.util.Map;
import org.springframework.core.MethodParameter;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.support.WebDataBinderFactory;
import org.springframework.web.context.request.NativeWebRequest;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.method.support.HandlerMethodArgumentResolver;
import org.springframework.web.method.support.ModelAndViewContainer;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * The one place that keeps merchants apart. It runs before every endpoint under /api/merchant/stores/{storeId}:
 * the store must belong to the merchant's tenant, otherwise the answer is 404, exactly as if it did not exist.
 * A controller gets the checked store by declaring a MerchantStore parameter.
 */
@Component
public class StoreAccess implements HandlerInterceptor, HandlerMethodArgumentResolver, WebMvcConfigurer {

    private static final String CHECKED_STORE = StoreAccess.class.getName();

    private final JdbcClient jdbc;

    StoreAccess(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (!(handler instanceof HandlerMethod)) {
            return true; // no endpoint here: Spring answers 404
        }
        Map<?, ?> path = (Map<?, ?>) request.getAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE);
        if (!(path.get("storeId") instanceof String storeId)) {
            throw new IllegalStateException("Endpoints under /api/merchant/stores/ must call the store {storeId}");
        }
        AppUser user = (AppUser) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        request.setAttribute(CHECKED_STORE, find(storeId, user));
        return true;
    }

    private MerchantStore find(String storeId, AppUser user) {
        if (!storeId.matches("\\d{1,9}")) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        return jdbc.sql("""
                        SELECT id, tenant_id, name, slug, currency, status
                        FROM stores WHERE id = :id AND tenant_id = :tenant
                        """)
                .param("id", Integer.valueOf(storeId))
                .param("tenant", user.tenantId())
                .query(MerchantStore.class)
                .optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @Override
    public boolean supportsParameter(MethodParameter parameter) {
        return parameter.getParameterType() == MerchantStore.class;
    }

    @Override
    public Object resolveArgument(MethodParameter parameter, ModelAndViewContainer container,
                                  NativeWebRequest request, WebDataBinderFactory binders) {
        Object store = request.getAttribute(CHECKED_STORE, RequestAttributes.SCOPE_REQUEST);
        if (store == null) {
            throw new IllegalStateException("MerchantStore works only under /api/merchant/stores/{storeId}");
        }
        return store;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this).addPathPatterns("/api/merchant/stores/{storeId}/**");
    }

    @Override
    public void addArgumentResolvers(List<HandlerMethodArgumentResolver> resolvers) {
        resolvers.add(this);
    }
}
