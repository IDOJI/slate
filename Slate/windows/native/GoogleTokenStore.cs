using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;

namespace Slate {
    internal interface IGoogleTokenStore { string Read(); void Write(string json); }
    // Generic credentials are per Windows user and never cross the WebView bridge.
    internal sealed class GoogleTokenStore : IGoogleTokenStore {
        private readonly string target;
        internal GoogleTokenStore(string profile) {using(var sha=SHA256.Create())target="Slate/Google/"+BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(profile.ToUpperInvariant()))).Replace("-","");}
        [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] private struct Credential {
            public uint Flags,Type;public string TargetName,Comment;public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
            public uint CredentialBlobSize;public IntPtr CredentialBlob;public uint Persist,AttributeCount;public IntPtr Attributes;public string TargetAlias,UserName;
        }
        [DllImport("advapi32.dll",EntryPoint="CredReadW",CharSet=CharSet.Unicode,SetLastError=true)] private static extern bool CredRead(string target,uint type,uint flags,out IntPtr pointer);
        [DllImport("advapi32.dll",EntryPoint="CredWriteW",CharSet=CharSet.Unicode,SetLastError=true)] private static extern bool CredWrite(ref Credential value,uint flags);
        [DllImport("advapi32.dll")] private static extern void CredFree(IntPtr pointer);
        public string Read() {IntPtr pointer;if(!CredRead(target,1,0,out pointer)){if(Marshal.GetLastWin32Error()==1168)return null;throw new Win32Exception();}try{var value=(Credential)Marshal.PtrToStructure(pointer,typeof(Credential));if(value.CredentialBlobSize>2560)throw new InvalidOperationException("Google credential size is invalid.");var bytes=new byte[value.CredentialBlobSize];try{Marshal.Copy(value.CredentialBlob,bytes,0,bytes.Length);return Encoding.UTF8.GetString(bytes);}finally{Array.Clear(bytes,0,bytes.Length);}}finally{CredFree(pointer);}}
        public void Write(string json) {var bytes=Encoding.UTF8.GetBytes(json??"{}");if(bytes.Length>2560)throw new InvalidOperationException("Google credential exceeds Windows storage limit.");IntPtr buffer=Marshal.AllocHGlobal(bytes.Length);try{Marshal.Copy(bytes,0,buffer,bytes.Length);var value=new Credential {Type=1,TargetName=target,UserName="Slate Google OAuth",Persist=2,CredentialBlobSize=(uint)bytes.Length,CredentialBlob=buffer};if(!CredWrite(ref value,0))throw new Win32Exception();}finally{for(int i=0;i<bytes.Length;i++)Marshal.WriteByte(buffer,i,0);Marshal.FreeHGlobal(buffer);Array.Clear(bytes,0,bytes.Length);}}
    }
}
