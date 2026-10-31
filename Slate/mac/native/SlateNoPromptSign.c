// Historical Background-session guard; retired 2026-10-31. See SlateSigningPreflight.m.
// Build tooling only; never shipped in Slate or its frozen credential service.
// A launchd Background job inherits a security session without GUI/TTY access.
// Check that restriction immediately before executing the unchanged Apple signer.
#include <Security/AuthSession.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <unistd.h>
#include <fcntl.h>
#include <stdio.h>
#include <string.h>
#include <errno.h>

static int finish(const char *path, const char *phase, int status,
                  int graphics, int tty) {
    int fd=open(path,O_WRONLY|O_CREAT|O_EXCL,0600);
    if(fd<0)return 74;
    int count=dprintf(fd,"{\"phase\":\"%s\",\"status\":%d,\"graphics\":%d,\"tty\":%d}\n",
                      phase,status,graphics,tty);
    int flushed=fsync(fd);close(fd);
    if(count<0||flushed)return 74;
    return status==0?0:1;
}
int main(int argc,const char *argv[]) {
    int checkOnly=argc==3&&strcmp(argv[1],"--check-session-only")==0;
    if(!checkOnly&&argc!=4)return 64;
    const char *result=argv[argc-1];
    if(result[0]!='/'||getuid()==0||getuid()!=geteuid())return 64;
    if(!checkOnly){
        if(strlen(argv[1])!=40||strspn(argv[1],"0123456789abcdefABCDEF")!=40)return 64;
        struct stat target;
        if(argv[2][0]!='/'||lstat(argv[2],&target)||!S_ISDIR(target.st_mode))return 64;
    }
    SessionAttributeBits attributes=0;
    OSStatus observed=SessionGetInfo(callerSecuritySession,NULL,&attributes);
    int graphics=!!(attributes&sessionHasGraphicAccess),tty=!!(attributes&sessionHasTTY);
    if(observed||graphics||tty)return finish(result,"session",observed?(int)observed:77,graphics,tty);
    if(checkOnly)return finish(result,"session",0,graphics,tty);
    int input=open("/dev/null",O_RDONLY);
    if(input<0||dup2(input,STDIN_FILENO)<0)return finish(result,"stdin",74,graphics,tty);
    if(input!=STDIN_FILENO)close(input);
    pid_t child=fork();
    if(child<0)return finish(result,"spawn",71,graphics,tty);
    if(child==0){
        execl("/usr/bin/codesign","codesign","--force","--sign",argv[1],
              "--options","runtime","--timestamp=none",argv[2],(char *)NULL);
        _exit(71);
    }
    int status;
    while(waitpid(child,&status,0)<0){if(errno!=EINTR)return finish(result,"wait",71,graphics,tty);}
    return finish(result,"sign",WIFEXITED(status)?WEXITSTATUS(status):128+WTERMSIG(status),graphics,tty);
}
