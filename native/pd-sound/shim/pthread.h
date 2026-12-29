// The few pthread calls that Pd uses, on Windows' own locks. Own code, for the trial.
#pragma once
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#include <process.h>
#include <errno.h>
#include <stdlib.h>
#include <time.h>
typedef SRWLOCK pthread_mutex_t; typedef CONDITION_VARIABLE pthread_cond_t;
typedef struct { SRWLOCK l; volatile LONG_PTR writer; } pthread_rwlock_t;
typedef struct { HANDLE h; DWORD id; } pthread_t; typedef void pthread_attr_t;
struct sched_param { int sched_priority; };
#define SCHED_FIFO 1
#define SCHED_RR 2
#define SCHED_OTHER 0
#define PTHREAD_MUTEX_INITIALIZER SRWLOCK_INIT
#define PTHREAD_RWLOCK_INITIALIZER { SRWLOCK_INIT, 0 }
#define PT static __inline int
PT pthread_mutex_init(pthread_mutex_t *m, const void *a) { (void)a; InitializeSRWLock(m); return 0; }
PT pthread_mutex_destroy(pthread_mutex_t *m) { (void)m; return 0; }
PT pthread_mutex_lock(pthread_mutex_t *m) { AcquireSRWLockExclusive(m); return 0; }
PT pthread_mutex_trylock(pthread_mutex_t *m) { return TryAcquireSRWLockExclusive(m) ? 0 : EBUSY; }
PT pthread_mutex_unlock(pthread_mutex_t *m) { ReleaseSRWLockExclusive(m); return 0; }
PT pthread_cond_init(pthread_cond_t *c, const void *a) { (void)a; InitializeConditionVariable(c); return 0; }
PT pthread_cond_destroy(pthread_cond_t *c) { (void)c; return 0; }
PT pthread_cond_signal(pthread_cond_t *c) { WakeConditionVariable(c); return 0; }
PT pthread_cond_wait(pthread_cond_t *c, pthread_mutex_t *m) { SleepConditionVariableSRW(c, m, INFINITE, 0); return 0; }
PT pthread_cond_timedwait(pthread_cond_t *c, pthread_mutex_t *m, const struct timespec *t) { struct timespec n; long long ms; timespec_get(&n, TIME_UTC); ms = (t->tv_sec - n.tv_sec) * 1000LL + (t->tv_nsec - n.tv_nsec) / 1000000; if (ms < 0) ms = 0; return SleepConditionVariableSRW(c, m, (DWORD)ms, 0) ? 0 : ETIMEDOUT; }
PT pthread_rwlock_rdlock(pthread_rwlock_t *r) { AcquireSRWLockShared(&r->l); return 0; }
PT pthread_rwlock_tryrdlock(pthread_rwlock_t *r) { return TryAcquireSRWLockShared(&r->l) ? 0 : EBUSY; }
PT pthread_rwlock_wrlock(pthread_rwlock_t *r) { AcquireSRWLockExclusive(&r->l); r->writer = GetCurrentThreadId(); return 0; }
PT pthread_rwlock_unlock(pthread_rwlock_t *r) { if (r->writer == (LONG_PTR)GetCurrentThreadId()) { r->writer = 0; ReleaseSRWLockExclusive(&r->l); } else ReleaseSRWLockShared(&r->l); return 0; }
static __inline pthread_t pthread_self(void) { pthread_t t; t.h = 0; t.id = GetCurrentThreadId(); return t; }
PT pthread_equal(pthread_t a, pthread_t b) { return a.id == b.id; }
PT pthread_setschedparam(pthread_t t, int p, const struct sched_param *s) { (void)t; (void)p; (void)s; return 0; }
struct pt_go { void *(*f)(void *); void *x; };
static unsigned __stdcall pt_run(void *v) { struct pt_go g = *(struct pt_go *)v; free(v); g.f(g.x); return 0; }
PT pthread_create(pthread_t *t, const void *a, void *(*f)(void *), void *x) { struct pt_go *g = (struct pt_go *)malloc(sizeof *g); unsigned id; (void)a; g->f = f; g->x = x; t->h = (HANDLE)_beginthreadex(0, 0, pt_run, g, 0, &id); t->id = id; return t->h ? 0 : EAGAIN; }
PT pthread_join(pthread_t t, void **r) { if (r) *r = 0; WaitForSingleObject(t.h, INFINITE); CloseHandle(t.h); return 0; }
#undef PT
